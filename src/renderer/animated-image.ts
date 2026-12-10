export interface AnimFrame {
  bitmap: CanvasImageSource;
  endSec: number;
}

export interface AnimatedFrames {
  frames: AnimFrame[];
  totalSec: number;
}

export interface LoadedImage extends HTMLImageElement {
  _gif?: AnimatedFrames | null;
  _id?: string;
}

export type ImageMap = Record<string, LoadedImage | undefined>;

interface ImageDecoderTrack {
  frameCount?: number;
}

interface ImageDecoderFrame {
  displayHeight?: number;
  codedHeight?: number;
  duration?: number;
  close(): void;
}

interface ImageDecoderLike {
  tracks: {
    ready: Promise<void>;
    selectedTrack?: ImageDecoderTrack | null;
  };
  completed: Promise<void>;
  decode(options: { frameIndex: number }): Promise<{ image: ImageDecoderFrame }>;
  close(): void;
}

type ImageDecoderCtor = new (init: { data: ArrayBuffer; type: string }) => ImageDecoderLike;

interface GifReader {
  bytes: Uint8Array;
  pos: number;
}

function readU16(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8);
}

function readSubBlocks(reader: GifReader): Uint8Array {
  const { bytes } = reader;
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (reader.pos < bytes.length) {
    const len = bytes[reader.pos++] ?? 0;
    if (!len) break;
    chunks.push(bytes.subarray(reader.pos, reader.pos + len));
    total += len;
    reader.pos += len;
  }

  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }

  return out;
}

function lzwReadCode(
  data: Uint8Array,
  bitPos: number,
  codeSize: number,
  eoi: number,
): { val: number; nextBitPos: number } {
  let val = 0;
  let pos = bitPos;

  for (let i = 0; i < codeSize; i++) {
    const bp = pos >> 3;
    if (bp >= data.length) return { val: eoi, nextBitPos: pos };
    if (((data[bp] ?? 0) >> (pos & 7)) & 1) val |= 1 << i;
    pos++;
  }

  return { val, nextBitPos: pos };
}

interface LzwState {
  clear: number;
  eoi: number;
  codeSize: number;
  nextCode: number;
  prev: number;
  first: number;
  outPos: number;
  prefix: Int32Array;
  suffix: Uint8Array;
  stack: Uint8Array;
  out: Uint8Array;
}

function lzwRecordCode(st: LzwState): void {
  if (st.prev < 0 || st.nextCode >= 4096) return;
  st.prefix[st.nextCode] = st.prev;
  st.suffix[st.nextCode] = st.first;
  st.nextCode++;
  if (st.nextCode === 1 << st.codeSize && st.codeSize < 12) st.codeSize++;
}

function lzwStep(st: LzwState, code: number): boolean {
  let c = code;
  let sp = 0;
  if (c >= st.nextCode) {
    if (st.prev < 0) return false;
    st.stack[sp++] = st.first;
    c = st.prev;
  }

  while (c >= st.clear && sp < 4096) {
    st.stack[sp++] = st.suffix[c] ?? 0;
    c = st.prefix[c] ?? 0;
  }

  st.first = st.suffix[c] ?? 0;
  st.stack[sp++] = st.first;

  while (sp > 0 && st.outPos < st.out.length) {
    st.out[st.outPos++] = st.stack[--sp] ?? 0;
  }

  lzwRecordCode(st);
  st.prev = code;
  return true;
}

function lzwDecode(minCode: number, data: Uint8Array, pixels: number): Uint8Array {
  const clear = 1 << minCode;
  const eoi = clear + 1;
  const st: LzwState = {
    clear,
    eoi,
    codeSize: minCode + 1,
    nextCode: eoi + 1,
    prev: -1,
    first: 0,
    outPos: 0,
    prefix: new Int32Array(4096),
    suffix: new Uint8Array(4096),
    stack: new Uint8Array(4096),
    out: new Uint8Array(pixels),
  };

  for (let i = 0; i < clear; i++) st.suffix[i] = i;

  let bitPos = 0;
  while (st.outPos < pixels) {
    const read = lzwReadCode(data, bitPos, st.codeSize, eoi);
    bitPos = read.nextBitPos;
    if (read.val === eoi) break;
    if (read.val === clear) {
      st.codeSize = minCode + 1;
      st.nextCode = eoi + 1;
      st.prev = -1;
      continue;
    }

    if (!lzwStep(st, read.val)) break;
  }

  return st.out;
}

function paintGifPatch(
  cc: CanvasRenderingContext2D,
  fx: number,
  fy: number,
  fw: number,
  fh: number,
  indices: Uint8Array,
  ct: Uint8Array,
  trans: number,
  interlaced: boolean,
): void {
  const patch = cc.getImageData(fx, fy, fw, fh);
  const pd = patch.data;
  const passes: ReadonlyArray<readonly [number, number]> = interlaced
    ? [
        [0, 8],
        [4, 8],
        [2, 4],
        [1, 2],
      ]
    : [[0, 1]];
  let srcRow = 0;

  for (const [startY, stepY] of passes) {
    for (let y = startY; y < fh; y += stepY) {
      for (let x = 0; x < fw; x++) {
        const ci = indices[srcRow * fw + x] ?? 0;
        if (ci === trans) continue;
        const o = (y * fw + x) * 4;
        pd[o] = ct[ci * 3] ?? 0;
        pd[o + 1] = ct[ci * 3 + 1] ?? 0;
        pd[o + 2] = ct[ci * 3 + 2] ?? 0;
        pd[o + 3] = 255;
      }

      srcRow++;
    }
  }

  cc.putImageData(patch, fx, fy);
}

interface GifGceState {
  disposal: number;
  trans: number;
  delay: number;
}

function readGifExtension(reader: GifReader, gce: GifGceState): void {
  const ext = reader.bytes[reader.pos++] ?? 0;
  if (ext === 0xf9) {
    reader.pos++; // block size (4)
    const pk = reader.bytes[reader.pos++] ?? 0;
    gce.disposal = (pk >> 2) & 7;
    const hasT = pk & 1;
    gce.delay = Math.max(2, readU16(reader.bytes, reader.pos)) * 0.01;
    reader.pos += 2;
    if (hasT) {
      gce.trans = reader.bytes[reader.pos++] ?? -1;
    } else {
      reader.pos++;
      gce.trans = -1;
    }

    reader.pos++; // terminator
    return;
  }

  readSubBlocks(reader);
}

function readGifImageFrame(
  reader: GifReader,
  gct: Uint8Array | null,
  comp: HTMLCanvasElement,
  cc: CanvasRenderingContext2D,
  gce: GifGceState,
): HTMLCanvasElement | null {
  const { bytes } = reader;
  const fx = readU16(bytes, reader.pos);
  const fy = readU16(bytes, reader.pos + 2);
  const fw = readU16(bytes, reader.pos + 4);
  const fh = readU16(bytes, reader.pos + 6);
  const pk = bytes[reader.pos + 8] ?? 0;
  reader.pos += 9;

  let ct = gct;
  if (pk & 0x80) {
    const n = 1 << ((pk & 7) + 1);
    ct = bytes.subarray(reader.pos, reader.pos + n * 3);
    reader.pos += n * 3;
  }

  const minCode = bytes[reader.pos++] ?? 0;
  const data = readSubBlocks(reader);
  if (!ct || !fw || !fh) return null;

  const indices = lzwDecode(minCode, data, fw * fh);
  const prevSnap = gce.disposal === 3 ? cc.getImageData(0, 0, comp.width, comp.height) : null;
  paintGifPatch(cc, fx, fy, fw, fh, indices, ct, gce.trans, !!(pk & 0x40));

  const snap = document.createElement("canvas");
  snap.width = comp.width;
  snap.height = comp.height;
  snap.getContext("2d")?.drawImage(comp, 0, 0);

  if (gce.disposal === 2) cc.clearRect(fx, fy, fw, fh);
  else if (gce.disposal === 3 && prevSnap) cc.putImageData(prevSnap, 0, 0);

  return snap;
}

function parseGifHeader(
  bytes: Uint8Array,
): { sw: number; sh: number; gct: Uint8Array | null; pos: number } | null {
  if (bytes.length < 14 || bytes[0] !== 0x47 || bytes[1] !== 0x49 || bytes[2] !== 0x46) {
    return null;
  }

  const sw = readU16(bytes, 6);
  const sh = readU16(bytes, 8);
  if (!sw || !sh) return null;

  const gPack = bytes[10] ?? 0;
  let pos = 13;
  let gct: Uint8Array | null = null;
  if (gPack & 0x80) {
    const n = 1 << ((gPack & 7) + 1);
    gct = bytes.subarray(pos, pos + n * 3);
    pos += n * 3;
  }

  return { sw, sh, gct, pos };
}

export function decodeGifJs(buf: ArrayBuffer): AnimatedFrames | null {
  const bytes = new Uint8Array(buf);
  const hdr = parseGifHeader(bytes);
  if (!hdr) return null;

  const comp = document.createElement("canvas");
  comp.width = hdr.sw;
  comp.height = hdr.sh;
  const cc = comp.getContext("2d");
  if (!cc) return null;

  const reader: GifReader = { bytes, pos: hdr.pos };
  const frames: AnimFrame[] = [];
  let acc = 0;
  const gce: GifGceState = { disposal: 0, trans: -1, delay: 0.1 };

  while (reader.pos < bytes.length && frames.length < 120) {
    const blk = bytes[reader.pos++] ?? 0;
    if (blk === 0x3b) break;
    if (blk === 0x21) {
      readGifExtension(reader, gce);
      continue;
    }

    if (blk !== 0x2c) break;

    const snap = readGifImageFrame(reader, hdr.gct, comp, cc, gce);
    if (snap) {
      acc += gce.delay;
      frames.push({ bitmap: snap, endSec: acc });
    }

    gce.disposal = 0;
    gce.trans = -1;
    gce.delay = 0.1;
  }

  return frames.length > 1 ? { frames, totalSec: acc } : null;
}

export function detectAnimMime(buf: ArrayBuffer): string {
  const b = new Uint8Array(buf);
  if (b.length >= 4 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) {
    return "image/gif";
  }

  if (
    b.length >= 12 &&
    b[0] === 0x52 &&
    b[1] === 0x49 &&
    b[2] === 0x46 &&
    b[3] === 0x46 &&
    b[8] === 0x57 &&
    b[9] === 0x45 &&
    b[10] === 0x42 &&
    b[11] === 0x50
  ) {
    return "image/webp";
  }

  if (b.length >= 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
    const hdr = String.fromCharCode(...b.subarray(8, Math.min(b.length, 48)));
    if (hdr.includes("avif") || hdr.includes("avis")) return "image/avif";
  }

  if (b.length >= 40 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    const hdr = String.fromCharCode(...b.subarray(8, Math.min(b.length, 96)));
    if (hdr.includes("acTL")) return "image/png";
  }

  return "";
}

async function decodeWithImageDecoder(
  buf: ArrayBuffer,
  cleanType: string,
): Promise<AnimatedFrames | null> {
  const g = globalThis as { ImageDecoder?: ImageDecoderCtor };
  if (typeof g.ImageDecoder !== "function") return null;

  try {
    const dec = new g.ImageDecoder({ data: buf.slice(0), type: cleanType });
    await dec.tracks.ready;
    await dec.completed;
    const count = dec.tracks.selectedTrack?.frameCount ?? 0;
    if (count <= 1) {
      dec.close();
      return null;
    }

    const frames: AnimFrame[] = [];
    let acc = 0;
    const step = count > 64 ? Math.ceil(count / 64) : 1;
    for (let i = 0; i < count; i += step) {
      const { image: vf } = await dec.decode({ frameIndex: i });
      const dur = Math.max(0.02, ((vf.duration || 100000) / 1e6) * step);
      const h = vf.displayHeight || vf.codedHeight || 0;
      const opts: ImageBitmapOptions | undefined =
        h > 128 ? { resizeHeight: 128, resizeQuality: "medium" } : undefined;
      const bm = opts
        ? await createImageBitmap(vf as unknown as ImageBitmapSource, opts)
        : await createImageBitmap(vf as unknown as ImageBitmapSource);
      vf.close();
      acc += dur;
      frames.push({ bitmap: bm, endSec: acc });
    }

    dec.close();
    return frames.length > 1 ? { frames, totalSec: acc } : null;
  } catch {
    return null;
  }
}

export async function decodeAnimatedImage(
  buf: ArrayBuffer,
  type?: string,
): Promise<AnimatedFrames | null> {
  const cleanType = detectAnimMime(buf) || (type ?? "").split(";")[0]?.trim().toLowerCase() || "";
  if (!["image/gif", "image/webp", "image/avif", "image/png"].includes(cleanType)) {
    return null;
  }

  const decoded = await decodeWithImageDecoder(buf, cleanType);
  if (decoded) return decoded;

  if (cleanType === "image/gif") {
    try {
      return decodeGifJs(buf);
    } catch {
      return null;
    }
  }

  return null;
}

function loadImgElement(url: string, cors: boolean): Promise<LoadedImage> {
  return new Promise((res, rej) => {
    const img = new Image() as LoadedImage;
    if (cors) img.crossOrigin = "anonymous";
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = url;
  });
}

export async function loadExternalImage(
  url: string,
  onAnimReady?: () => void,
): Promise<LoadedImage> {
  let img: LoadedImage;
  try {
    img = await loadImgElement(url, true);
  } catch {
    img = await loadImgElement(url, false);
  }

  const decodeBg = async () => {
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      const buf = await res.arrayBuffer();
      const animMime = detectAnimMime(buf);
      if (!animMime) return;
      img._gif = await decodeAnimatedImage(buf, animMime);
      if (img._gif && onAnimReady) onAnimReady();
    } catch {
      // Static image fallback when CORS fetch is blocked
    }
  };

  if (onAnimReady) void decodeBg();
  else await decodeBg();
  return img;
}

export function resolveImageFrame(
  image: LoadedImage,
  seconds: number,
): { img: CanvasImageSource; idx: number } {
  const g = image._gif;
  if (!g?.frames.length) return { img: image, idx: 0 };
  const t = ((seconds % g.totalSec) + g.totalSec) % g.totalSec;
  for (let i = 0; i < g.frames.length; i++) {
    const frame = g.frames[i];
    if (frame && t <= frame.endSec) return { img: frame.bitmap, idx: i };
  }

  const lastIdx = g.frames.length - 1;
  const last = g.frames[lastIdx];
  return { img: last ? last.bitmap : image, idx: lastIdx };
}
