import { fromBase64Url, toBase64Url } from "../base64url.js";
import { versioned } from "../decoration-format.js";
import { basePath, widgetOrigin, widgetPath } from "../routes.js";
import { localAssetIds } from "./codec.js";
import type { WidgetConfig } from "./schema.js";
import { isWidgetConfig } from "./validation.js";

const TAG_RAW = 0;
const TAG_DEFLATE = 1;
const MAX_URL_LENGTH = 32_000;
const MAX_DECOMPRESSED_BYTES = 512 * 1024;

async function readStream(
  stream: ReadableStream<Uint8Array>,
  maxBytes?: number,
): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (maxBytes !== undefined && total > maxBytes) {
        await reader.cancel();
        throw new Error("Payload exceeds size limit");
      }

      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return out;
}

async function transformBytes(
  bytes: Uint8Array,
  stream: CompressionStream | DecompressionStream,
  maxBytes?: number,
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  const copy = bytes.slice();
  const reading = readStream(stream.readable, maxBytes);
  // Prevent unhandledRejection if reading aborts before writer.write settles.
  reading.catch(() => undefined);
  try {
    await writer.write(copy);
    await writer.close();
  } catch {
    // Let reading reject if the stream was cancelled early (e.g. size limit).
  } finally {
    writer.releaseLock();
  }

  return reading;
}

async function encodeRawBytes(raw: Uint8Array): Promise<string> {
  let tag = TAG_RAW;
  let body: Uint8Array = raw;

  if (typeof CompressionStream === "function") {
    try {
      const compressed = await transformBytes(raw, new CompressionStream("deflate-raw"));
      if (compressed.byteLength < raw.byteLength) {
        tag = TAG_DEFLATE;
        body = compressed;
      }
    } catch {
      // Fall back to uncompressed UTF-8 payload.
    }
  }

  const payload = new Uint8Array(1 + body.byteLength);
  payload[0] = tag;
  payload.set(body, 1);

  return `#w=${toBase64Url(payload)}`;
}

function encodeWidgetJson(widget: WidgetConfig): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(versioned(widget)));
}

export async function encodeWidgetHash(widget: WidgetConfig): Promise<string> {
  return encodeRawBytes(encodeWidgetJson(widget));
}

export async function decodeWidgetHash(hash: string): Promise<WidgetConfig | null> {
  const encoded = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash).get("w");
  if (!encoded || encoded.length > MAX_URL_LENGTH) return null;

  const payload = fromBase64Url(encoded);
  if (!payload || payload.byteLength < 2) return null;

  const tag = payload[0];
  const body = payload.subarray(1);

  let jsonBytes: Uint8Array;
  if (tag === TAG_RAW) {
    if (body.byteLength > MAX_DECOMPRESSED_BYTES) return null;
    jsonBytes = body;
  } else if (tag === TAG_DEFLATE && typeof DecompressionStream === "function") {
    try {
      jsonBytes = await transformBytes(
        body,
        new DecompressionStream("deflate-raw"),
        MAX_DECOMPRESSED_BYTES,
      );
    } catch {
      return null;
    }
  } else {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(jsonBytes));
    return isWidgetConfig(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function buildDirectWidgetUrl(
  widget: WidgetConfig,
  origin = widgetOrigin(),
  base = basePath(),
): Promise<string | null> {
  if (!widget.layers.length || localAssetIds(widget).length > 0) return null;

  const raw = encodeWidgetJson(widget);
  if (raw.byteLength > MAX_DECOMPRESSED_BYTES) return null;

  const hash = await encodeRawBytes(raw);
  const url = `${origin}${widgetPath(base)}${hash}`;
  return url.length <= MAX_URL_LENGTH ? url : null;
}
