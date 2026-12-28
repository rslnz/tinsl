import assert from "node:assert/strict";
import { it } from "node:test";
import { fromBase64Url, toBase64Url } from "../base64url.js";
import { type CanvasWidget, createEffect } from "./schema.js";
import { buildDirectWidgetUrl, decodeWidgetHash, encodeWidgetHash } from "./url-codec.js";

function sampleWidget(): CanvasWidget {
  return {
    id: "canvas",
    type: "canvas",
    layers: [
      {
        id: "frame",
        kind: "path",
        visible: true,
        closed: true,
        points: [
          [0.1, 0.1],
          [0.9, 0.1],
          [0.9, 0.9],
          [0.1, 0.9],
        ],
        effects: [createEffect("garland", true)],
      },
    ],
  };
}

it("round-trips a valid widget config including pads and referenceSize", async () => {
  const widget: CanvasWidget = {
    ...sampleWidget(),
    pads: [24, 16, 24, 16],
    referenceSize: { w: 1312, h: 768 },
  };
  const layer = widget.layers[0];
  assert.ok(layer);
  layer.pixelFrame = { width: 1280, height: 720 };

  const hash = await encodeWidgetHash(widget);
  assert.ok(hash.startsWith("#w="));

  const decoded = await decodeWidgetHash(hash);
  assert.ok(decoded);
  assert.equal(decoded.id, widget.id);
  assert.deepEqual(decoded.layers[0]?.pixelFrame, layer.pixelFrame);
  assert.deepEqual(decoded.pads, [24, 16, 24, 16]);
  assert.deepEqual(decoded.referenceSize, { w: 1312, h: 768 });
});

it("upgrades unmarked links before rendering without losing extensions", async () => {
  const widget = { ...sampleWidget(), extra: { name: "v1" } };
  const bytes = new TextEncoder().encode(JSON.stringify(widget));
  const hash = toBase64Url(new Uint8Array([0, ...bytes]));
  assert.deepEqual(await decodeWidgetHash(`#w=${hash}`), { ...widget, schemaVersion: 2 });
});

it("rejects deflate payloads that exceed the decompressed size limit", async () => {
  const huge = new TextEncoder().encode(" ".repeat(600_000));
  const stream = new CompressionStream("deflate-raw");
  const writer = stream.writable.getWriter();

  const chunks: Uint8Array[] = [];
  const reader = stream.readable.getReader();
  const reading = (async () => {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
    }
  })();

  await writer.write(huge);
  await writer.close();
  await reading;

  const total = chunks.reduce((n, c) => n + c.byteLength, 0);
  const payload = new Uint8Array(1 + total);
  payload[0] = 1;
  let off = 1;

  for (const c of chunks) {
    payload.set(c, off);
    off += c.byteLength;
  }

  let binary = "";
  for (const b of payload) binary += String.fromCharCode(b);
  const b64 = btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");

  assert.equal(await decodeWidgetHash(`#w=${b64}`), null);
});

it("rejects corrupted hashes and newer schema versions", async () => {
  assert.equal(await decodeWidgetHash("#w=%%%invalid"), null);

  const future = JSON.stringify({ ...sampleWidget(), schemaVersion: 999 });
  const raw = new TextEncoder().encode(future);
  const payload = new Uint8Array(1 + raw.byteLength);
  payload[0] = 0;
  payload.set(raw, 1);
  let binary = "";
  for (const b of payload) binary += String.fromCharCode(b);
  const b64 = btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");

  assert.equal(await decodeWidgetHash(`#w=${b64}`), null);
});

it("skips direct URL generation when local uploaded images are present", async () => {
  const widget = sampleWidget();
  const direct = await buildDirectWidgetUrl(widget, "https://example.com", "/");
  assert.ok(direct?.startsWith("https://example.com/w/#w="));

  const layer = widget.layers[0];
  if (layer && "kind" in layer && layer.kind === "path") {
    layer.effects[0] = { ...createEffect("garland", true), assets: ["local-image-id"] };
  }

  assert.equal(await buildDirectWidgetUrl(widget, "https://example.com", "/"), null);
});

it("rejects direct URLs whose uncompressed JSON exceeds the decode byte limit", async () => {
  const widget = sampleWidget();
  const layer = widget.layers[0];
  if (layer && "kind" in layer && layer.kind === "path") {
    layer.points = Array.from({ length: 60_000 }, () => [0.5, 0.5] as [number, number]);
  }

  assert.equal(await buildDirectWidgetUrl(widget, "https://example.com", "/"), null);
});

it("rejects untrusted hashes with malformed bulbShapes pools", async () => {
  const bad = sampleWidget();
  const layer = bad.layers[0];
  if (layer && "kind" in layer && layer.kind === "path") {
    (layer.effects[0] as unknown as Record<string, unknown>).bulbShapes = [123];
  }

  const hash = await encodeWidgetHash(bad);
  assert.equal(await decodeWidgetHash(hash), null);
});

it("rejects untrusted hashes with malformed pools inside segmentOverrides", async () => {
  const bad = sampleWidget();
  const layer = bad.layers[0];
  if (layer && "kind" in layer && layer.kind === "path") {
    (layer.effects[0] as unknown as Record<string, unknown>).segmentOverrides = {
      0: { bulbShapes: [123] },
    };
  }

  const hash = await encodeWidgetHash(bad);
  assert.equal(await decodeWidgetHash(hash), null);
});

it("round-trips chunked base64url bytes and rejects malformed inputs", () => {
  const bytes = new Uint8Array(9000);
  for (let i = 0; i < bytes.length; i++) bytes[i] = i & 0xff;
  assert.deepEqual(fromBase64Url(toBase64Url(bytes)), bytes);
  assert.equal(fromBase64Url(""), null);
  assert.equal(fromBase64Url("abc+def"), null);
  assert.equal(fromBase64Url("a"), null);
});

it("rejects malformed numeric parameters even in a compressed widget URL", async () => {
  const config = sampleWidget();
  const item = config.layers[0];
  assert.ok(item && "effects" in item && item.effects[0]);
  Object.assign(item.effects[0], { size: "24px" });
  assert.equal(await decodeWidgetHash(await encodeWidgetHash(config)), null);
});
