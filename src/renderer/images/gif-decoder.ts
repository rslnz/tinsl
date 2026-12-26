import type { AnimatedFrames, AnimFrame } from "./animated-image.js";
import { frameDuration } from "./frame-time.js";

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
    const end = Math.min(bytes.length, reader.pos + len);
    chunks.push(bytes.subarray(reader.pos, end));
    total += end - reader.pos;
    reader.pos = end;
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
  if (reader.pos >= reader.bytes.length) return;
  const ext = reader.bytes[reader.pos++] ?? 0;
  if (ext === 0xf9) {
    if (reader.pos + 6 > reader.bytes.length) {
      reader.pos = reader.bytes.length;
      return;
    }

    reader.pos++; // block size (4)
    const pk = reader.bytes[reader.pos++] ?? 0;
    gce.disposal = (pk >> 2) & 7;
    const hasT = pk & 1;
    gce.delay = frameDuration(readU16(reader.bytes, reader.pos) * 10_000);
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
  retain: boolean,
): HTMLCanvasElement | null | undefined {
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
  if (
    !ct ||
    !fw ||
    !fh ||
    fx + fw > comp.width ||
    fy + fh > comp.height ||
    minCode < 2 ||
    minCode > 11
  ) {
    return null;
  }

  const indices = lzwDecode(minCode, data, fw * fh);
  const prevSnap = gce.disposal === 3 ? cc.getImageData(0, 0, comp.width, comp.height) : null;
  paintGifPatch(cc, fx, fy, fw, fh, indices, ct, gce.trans, !!(pk & 0x40));

  const snap = retain ? snapshot(comp) : undefined;

  if (gce.disposal === 2) cc.clearRect(fx, fy, fw, fh);
  else if (gce.disposal === 3 && prevSnap) cc.putImageData(prevSnap, 0, 0);

  return snap;
}

function snapshot(comp: HTMLCanvasElement) {
  const scale = comp.height > 128 ? 128 / comp.height : 1;
  const snap = document.createElement("canvas");
  snap.width = Math.max(1, Math.round(comp.width * scale));
  snap.height = Math.max(1, Math.round(comp.height * scale));
  snap.getContext("2d")?.drawImage(comp, 0, 0, snap.width, snap.height);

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
  if (!sw || !sh || sw > 4096 || sh > 4096) return null;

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

function compactFrames(frames: AnimFrame[]) {
  for (let i = 0; i < frames.length; i += 2) {
    const first = frames[i],
      second = frames[i + 1];
    if (first && second) frames[i / 2] = { bitmap: first.bitmap, endSec: second.endSec };
  }

  frames.length /= 2;
}

function gifSamples() {
  const frames: AnimFrame[] = [];
  let micros = 0;
  let stride = 1;
  let index = 0;
  return {
    retain() {
      // A streaming GIF has no frame count. Compact pairs when the bitmap budget fills.
      if (frames.length === 120 && index % stride === 0) {
        compactFrames(frames);
        stride *= 2;
      }

      return index % stride === 0;
    },
    append(bitmap: HTMLCanvasElement | undefined, duration: number) {
      index++;
      micros += duration;
      const endSec = micros / 1e6;
      const last = frames.at(-1);
      if (bitmap) frames.push({ bitmap, endSec });
      else if (last) last.endSec = endSec;
    },
    result() {
      return frames.length > 1 ? { frames, totalSec: micros / 1e6 } : null;
    },
  };
}

export function decodeGifJs(buf: ArrayBuffer): AnimatedFrames | null {
  const bytes = new Uint8Array(buf);
  const hdr = parseGifHeader(bytes);
  if (!hdr) return null;

  const comp = document.createElement("canvas");
  comp.width = hdr.sw;
  comp.height = hdr.sh;
  const cc = comp.getContext("2d", { willReadFrequently: true });
  if (!cc) return null;

  const reader: GifReader = { bytes, pos: hdr.pos };
  const gce: GifGceState = { disposal: 0, trans: -1, delay: frameDuration() };
  const frames = gifSamples();

  while (reader.pos < bytes.length) {
    const blk = bytes[reader.pos++] ?? 0;
    if (blk === 0x3b) break;
    if (blk === 0x21) {
      readGifExtension(reader, gce);
      continue;
    }

    if (blk !== 0x2c) break;

    const snap = readGifImageFrame(reader, hdr.gct, comp, cc, gce, frames.retain());
    if (snap !== null) frames.append(snap, gce.delay);

    gce.disposal = 0;
    gce.trans = -1;
    gce.delay = frameDuration();
  }

  return frames.result();
}
