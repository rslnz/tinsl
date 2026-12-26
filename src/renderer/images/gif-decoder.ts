import { decompressFrame, type ParsedFrameWithoutPatch, type ParsedGif, parseGIF } from "gifuct-js";
import { createCanvas } from "../surface.js";
import type { AnimatedFrames } from "./animated-image.js";
import { frameTimeline } from "./frame-time.js";

type GifFrame = Parameters<typeof decompressFrame>[0];

interface Composition {
  ctx: CanvasRenderingContext2D;
  strip: CanvasRenderingContext2D;
  patch: ImageData;
}

const MAX_HEIGHT = 128;

function validImage(frame: GifFrame, gif: ParsedGif): boolean {
  const { left, top, width, height, lct } = frame.image.descriptor;
  const { minCodeSize, blocks } = frame.image.data;
  return (
    width > 0 &&
    height > 0 &&
    left + width <= gif.lsd.width &&
    top + height <= gif.lsd.height &&
    (lct.exists || !!gif.gct) &&
    minCodeSize >= 2 &&
    minCodeSize <= 11 &&
    blocks.length > 0
  );
}

function imageFrames(gif: ParsedGif): GifFrame[] {
  const frames: GifFrame[] = [];
  let control: GifFrame["gce"] | undefined;
  for (const block of gif.frames) {
    // Comments between a control extension and its image can split them into different blocks.
    if ("gce" in block) control = block.gce;
    if (!("image" in block)) continue;
    if (control) block.gce = control;
    control = undefined;
    if (validImage(block, gif)) frames.push(block);
  }

  return frames;
}

const PASSES = [
  [0, 8],
  [4, 8],
  [2, 4],
  [1, 2],
] as const;

function interlacedRows(height: number): Uint16Array {
  const rows = new Uint16Array(height);
  let source = 0;
  for (const [first, step] of PASSES) {
    for (let y = first; y < height; y += step) rows[y] = source++;
  }

  return rows;
}

function palette(colors: ParsedGif["gct"]): Uint32Array {
  const bytes = new Uint8Array(256 * 4);
  for (let i = 3; i < bytes.length; i += 4) bytes[i] = 255;
  for (const [index, color] of colors.entries()) bytes.set(color, index * 4);
  return new Uint32Array(bytes.buffer);
}

function composition(width: number, height: number): Composition | null {
  const rows = Math.min(MAX_HEIGHT, height);
  const ctx = createCanvas(width, height, { willReadFrequently: true })?.ctx;
  const strip = createCanvas(width, rows, { willReadFrequently: true })?.ctx;
  if (!ctx || !strip) return null;

  // Reuse a short RGBA strip alongside gifuct's full frame of palette indices.
  return { ctx, strip, patch: strip.createImageData(width, rows) };
}

function paint(
  { ctx, strip, patch }: Composition,
  frame: ParsedFrameWithoutPatch,
  rows?: Uint16Array,
): void {
  const { left, top, width, height } = frame.dims;
  const { pixels, colorTable, transparentIndex } = frame;
  const colors = palette(colorTable);
  const transparent = transparentIndex !== undefined && pixels.includes(transparentIndex);
  if (transparent) colors[transparentIndex] = 0;

  const data = new Uint32Array(patch.data.buffer);
  for (let start = 0; start < height; start += patch.height) {
    const lines = Math.min(height - start, patch.height);
    for (let y = start; y < start + lines; y++) {
      let dest = (y - start) * patch.width;
      let src = (rows?.[y] ?? y) * width;
      for (let x = 0; x < width; x++) data[dest++] = colors[pixels[src++] ?? 0] ?? 0;
    }

    if (transparent) {
      strip.putImageData(patch, 0, 0, 0, 0, width, lines);
      ctx.drawImage(strip.canvas, 0, 0, width, lines, left, top + start, width, lines);
    } else ctx.putImageData(patch, left, top + start, 0, 0, width, lines);
  }
}

function snapshot(comp: HTMLCanvasElement): HTMLCanvasElement | null {
  const scale = Math.min(1, MAX_HEIGHT / comp.height);
  const snap = createCanvas(Math.round(comp.width * scale), Math.round(comp.height * scale), {
    willReadFrequently: true,
  });
  if (!snap) return null;

  const { ctx, canvas } = snap;
  ctx.drawImage(comp, 0, 0, canvas.width, canvas.height);
  // Flush the scaled draw so Chromium doesn't retain a full-size source for every snapshot.
  if (scale < 1) ctx.getImageData(0, 0, 1, 1);
  return canvas;
}

function composite(
  surface: Composition,
  block: GifFrame,
  gct: ParsedGif["gct"],
  retain: boolean,
): HTMLCanvasElement | null {
  const { ctx } = surface;
  const { left, top, width, height, lct } = block.image.descriptor;
  const disposal = block.gce?.extras.disposal;
  if (!retain && (disposal === 2 || disposal === 3)) {
    if (disposal === 2) ctx.clearRect(left, top, width, height);
    return null;
  }

  // Map rows while compositing instead of allocating a second full-sized array in gifuct.
  const rows = lct.interlaced ? interlacedRows(height) : undefined;
  lct.interlaced = false;
  const frame = decompressFrame(block, gct, false);
  const previous = disposal === 3 ? ctx.getImageData(left, top, width, height) : null;

  paint(surface, frame, rows);
  const bitmap = retain ? snapshot(ctx.canvas) : null;
  if (disposal === 2) ctx.clearRect(left, top, width, height);
  else if (previous) ctx.putImageData(previous, left, top);

  return bitmap;
}

export function decodeGifJs(buf: ArrayBuffer): AnimatedFrames | null {
  if (buf.byteLength < 14) return null;
  const gif = parseGIF(buf);
  const { width, height } = gif.lsd;
  if (gif.header.signature !== "GIF" || !width || !height || width > 4096 || height > 4096) {
    return null;
  }

  const images = imageFrames(gif);
  if (images.length < 2) return null;

  const surface = composition(width, height);
  if (!surface) return null;

  const timeline = frameTimeline<HTMLCanvasElement>(images.length, 120);
  for (const [index, image] of images.entries()) {
    const retain = timeline.retain(index);
    const bitmap = composite(surface, image, gif.gct, retain);
    if (retain && !bitmap) return null;

    // gifuct substitutes 100 ms for zero; preserve explicit zeros and missing delays separately.
    const delay = image.gce?.delay;
    timeline.append(bitmap, delay === undefined ? undefined : delay * 10_000);
  }

  return timeline.result();
}
