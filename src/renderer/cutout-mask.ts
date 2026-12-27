import { pointBounds } from "../shared/geometry/points.js";
import type { CutoutMask } from "../shared/widget/cutouts.js";
import type { Point2D } from "../shared/widget/schema.js";
import { createCanvas, shiftPoints, tracePath2D } from "./canvas.js";
import { edtDistances, featherDistances, NO_CLIP, type PixelGrid } from "./feather-distance.js";
import {
  type MaskBuffer,
  type RenderCache,
  rasterCoordinate,
  SOFT_MASK_PIXELS,
} from "./render-cache.js";

interface RasterSize {
  width: number;
  height: number;
}

interface PlacedSprite {
  key: string;
  sprite: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
}

const spriteAlphas = new WeakMap<HTMLCanvasElement, Uint8Array>();

function overlaps(a: PlacedSprite, b: PlacedSprite): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function collectComponent(
  entries: PlacedSprite[],
  visited: Uint8Array,
  start: number,
): PlacedSprite[] {
  const first = entries[start];
  if (!first) return [];

  visited[start] = 1;
  const component: PlacedSprite[] = [first];

  for (let cursor = 0; cursor < component.length; cursor++) {
    const a = component[cursor];
    if (!a) continue;

    for (let j = start + 1; j < entries.length; j++) {
      const b = entries[j];
      if (!visited[j] && b && overlaps(a, b)) {
        visited[j] = 1;
        component.push(b);
      }
    }
  }

  return component;
}

function groupOverlapping(entries: PlacedSprite[]): {
  solo: PlacedSprite[];
  groups: PlacedSprite[][];
} {
  const visited = new Uint8Array(entries.length);
  const solo: PlacedSprite[] = [];
  const groups: PlacedSprite[][] = [];

  for (let i = 0; i < entries.length; i++) {
    if (visited[i]) continue;

    const component = collectComponent(entries, visited, i);
    if (component.length === 1 && component[0]) solo.push(component[0]);
    else if (component.length > 1) groups.push(component);
  }

  return { solo, groups };
}

type MaskRect = Omit<MaskBuffer, "canvas">;

function groupKey(entries: PlacedSprite[], rect: MaskRect): string {
  let key = `${rect.left},${rect.top}:${rect.width}x${rect.height}`;
  for (const { key: spriteKey, x, y } of entries) {
    key += `;${spriteKey}@${Math.round(x)},${Math.round(y)}`;
  }

  return key;
}

function mergedBounds(entries: PlacedSprite[], size: RasterSize) {
  let left = size.width;
  let top = size.height;
  let right = 0;
  let bottom = 0;

  for (const { x, y, w, h } of entries) {
    left = Math.min(left, Math.floor(x));
    top = Math.min(top, Math.floor(y));
    right = Math.max(right, Math.ceil(x + w));
    bottom = Math.max(bottom, Math.ceil(y + h));
  }

  left = Math.max(0, left);
  top = Math.max(0, top);
  const width = Math.min(size.width, right) - left;
  const height = Math.min(size.height, bottom) - top;

  return width > 0 && height > 0 ? { left, top, width, height } : undefined;
}

function buildMergedMask(entries: PlacedSprite[], rect: MaskRect): MaskBuffer | undefined {
  const surface = createCanvas(rect.width, rect.height);
  if (!surface) return;

  const { canvas, ctx } = surface;

  const pixels = ctx.createImageData(rect.width, rect.height);
  for (const { sprite, x, y } of entries) {
    mergeSprite(pixels, sprite, Math.round(x) - rect.left, Math.round(y) - rect.top);
  }

  ctx.putImageData(pixels, 0, 0);
  return { canvas, ...rect };
}

function drawMergedGroup(
  ctx: CanvasRenderingContext2D,
  cache: RenderCache,
  entries: PlacedSprite[],
  size: RasterSize,
  dest: readonly [number, number, number, number],
): boolean {
  const [dx, dy, dw, dh] = dest;
  const kx = dw / size.width;
  const ky = dh / size.height;

  const rect = mergedBounds(entries, size);
  if (!rect) return true;

  const key = groupKey(entries, rect);
  const buffer = cache.maskBuffers.getOrCreate(key, () => buildMergedMask(entries, rect));
  if (!buffer) return false;

  ctx.drawImage(
    buffer.canvas,
    0,
    0,
    buffer.width,
    buffer.height,
    dx + buffer.left * kx,
    dy + buffer.top * ky,
    buffer.width * kx,
    buffer.height * ky,
  );
  return true;
}

export function drawCutoutMask(
  ctx: CanvasRenderingContext2D,
  cache: RenderCache,
  cutouts: CutoutMask[],
  size: RasterSize,
  bounds: RasterSize,
  dest: readonly [number, number, number, number],
): boolean {
  let { entries, complete } = resolveSprites(cache, cutouts, size, bounds);
  if (!entries.length) return complete;

  const [dx, dy, dw, dh] = dest;
  const kx = dw / size.width;
  const ky = dh / size.height;
  const { solo, groups } = groupOverlapping(entries);

  for (const { sprite, x, y, w, h } of solo) {
    ctx.drawImage(sprite, dx + x * kx, dy + y * ky, w * kx, h * ky);
  }

  for (const group of groups) {
    if (!drawMergedGroup(ctx, cache, group, size, dest)) complete = false;
  }

  return complete;
}

function resolveCutoutRect(points: Point2D[], size: RasterSize, scaleX: number, scaleY: number) {
  if (points.length < 3) return;

  const box = pointBounds(points);
  const rawLeft = box.left * scaleX;
  const rawTop = box.top * scaleY;
  const rawRight = box.right * scaleX;
  const rawBottom = box.bottom * scaleY;

  const w = Math.max(1, Math.ceil(rawRight - rawLeft));
  const h = Math.max(1, Math.ceil(rawBottom - rawTop));
  if (rawLeft + w <= 0 || rawTop + h <= 0 || rawLeft >= size.width || rawTop >= size.height) return;

  // Clipping limits memory use for large offscreen cutouts.
  if (w > 2048 || h > 2048 || w * h > SOFT_MASK_PIXELS) {
    const left = Math.max(0, Math.floor(rawLeft));
    const top = Math.max(0, Math.floor(rawTop));
    const right = Math.min(size.width, Math.ceil(rawRight));
    const bottom = Math.min(size.height, Math.ceil(rawBottom));
    if (right <= left || bottom <= top) return;

    return {
      x: left,
      y: top,
      w: right - left,
      h: bottom - top,
      originX: left / scaleX,
      originY: top / scaleY,
      clip: {
        left: left > rawLeft + 1e-6,
        top: top > rawTop + 1e-6,
        right: right < rawRight - 1e-6,
        bottom: bottom < rawBottom - 1e-6,
      },
    };
  }

  return { x: rawLeft, y: rawTop, w, h, originX: box.left, originY: box.top, clip: NO_CLIP };
}

type CutoutRect = NonNullable<ReturnType<typeof resolveCutoutRect>>;

function resolveSprites(
  cache: RenderCache,
  cutouts: CutoutMask[],
  size: RasterSize,
  bounds: RasterSize,
): { entries: PlacedSprite[]; complete: boolean } {
  const scaleX = size.width / bounds.width;
  const scaleY = size.height / bounds.height;
  const entries: PlacedSprite[] = [];
  let complete = true;

  for (const { points, softness } of cutouts) {
    const rect = resolveCutoutRect(points, size, scaleX, scaleY);
    if (!rect) continue;

    const resolved = cutoutSprite(cache, points, softness, scaleX, scaleY, rect);
    if (!resolved) {
      complete = false;
      continue;
    }

    entries.push({ ...resolved, x: rect.x, y: rect.y, w: rect.w, h: rect.h });
  }

  return { entries, complete };
}

function cutoutSprite(
  { masks, measureFeather }: RenderCache,
  points: Point2D[],
  softness: number,
  scaleX: number,
  scaleY: number,
  rect: CutoutRect,
): { key: string; sprite: HTMLCanvasElement } | undefined {
  const { originX, originY, w: width, h: height, clip } = rect;
  const clipBits =
    Number(clip.top) |
    (Number(clip.right) << 1) |
    (Number(clip.bottom) << 2) |
    (Number(clip.left) << 3);

  let spriteKey = `${width}x${height}:${clipBits}:${scaleX}:${scaleY}:${softness}`;
  for (const [x, y] of points) {
    spriteKey += `:${rasterCoordinate(x - originX)},${rasterCoordinate(y - originY)}`;
  }

  const sprite = masks.getOrCreate(spriteKey, () =>
    buildCutoutSprite(measureFeather, points, softness, scaleX, scaleY, rect),
  );
  return sprite && { key: spriteKey, sprite };
}

function buildCutoutSprite(
  measureFeather: RenderCache["measureFeather"],
  points: Point2D[],
  softness: number,
  scaleX: number,
  scaleY: number,
  { originX, originY, w: width, h: height, clip }: CutoutRect,
): HTMLCanvasElement | undefined {
  const local = shiftPoints(points, -originX, -originY);

  const surface = createCanvas(width, height, { willReadFrequently: true });
  if (!surface) return;

  const { canvas: sprite, ctx } = surface;
  ctx.fill(tracePath2D(local, true, scaleX, scaleY), "evenodd");
  const image = ctx.getImageData(0, 0, width, height);

  const reach = measureFeather(local, softness);
  const grid: PixelGrid = { left: 0, top: 0, width, height, scaleX, scaleY };
  const { distances, edgeBias } = maskDistances(local, grid, image.data, reach, clip);
  const alphaBytes = applyFeather(image, distances, reach, 1 - softness / 100, edgeBias);

  ctx.putImageData(image, 0, 0);
  spriteAlphas.set(sprite, alphaBytes);

  return sprite;
}

function maskDistances(
  points: Point2D[],
  grid: PixelGrid,
  data: Uint8ClampedArray,
  reach: number,
  clip: CutoutRect["clip"],
) {
  if (!(reach > 0)) return { distances: undefined, edgeBias: 0 };
  if (points.length <= 12) return { distances: featherDistances(points, grid, reach), edgeBias: 0 };

  const { width, height, scaleX, scaleY } = grid;
  const edgeBias = 0.5 / Math.min(scaleX, scaleY);
  const distances = edtDistances(data, width, height, scaleX, scaleY, reach + edgeBias, clip);

  return { distances, edgeBias };
}

function applyFeather(
  { data, width, height }: ImageData,
  distances: Float32Array | undefined,
  reach: number,
  strength: number,
  edgeBias: number,
): Uint8Array {
  const pixels = width * height;
  const limit = reach ** 2;
  const alphaBytes = new Uint8Array(pixels);

  for (let i = 0; i < pixels; i++) {
    const offset = i * 4 + 3;
    const coverage = data[offset] ?? 0;
    if (!coverage) continue;

    let feather = 1;
    if (distances) {
      const dist = Math.max(0, Math.sqrt(distances[i] ?? limit) - edgeBias);
      feather = Math.min(1, dist / reach);
    }

    const value = Math.round(coverage * strength * feather * feather * (3 - 2 * feather));
    data[offset] = value;
    alphaBytes[i] = value;
  }

  return alphaBytes;
}

function mergeSprite(alpha: ImageData, sprite: HTMLCanvasElement, left: number, top: number): void {
  const cachedAlpha = spriteAlphas.get(sprite);
  if (!cachedAlpha) return;

  const { width, height } = sprite;
  const startRow = Math.max(0, -top);
  const endRow = Math.min(height, alpha.height - top);
  const startCol = Math.max(0, -left);
  const endCol = Math.min(width, alpha.width - left);
  if (startRow >= endRow || startCol >= endCol) return;

  for (let row = startRow; row < endRow; row++) {
    const srcRow = row * width;
    const dstRow = (row + top) * alpha.width + left;

    for (let col = startCol; col < endCol; col++) {
      const value = cachedAlpha[srcRow + col] ?? 0;
      if (!value) continue;

      const target = (dstRow + col) * 4 + 3;
      if (value > (alpha.data[target] ?? 0)) alpha.data[target] = value;
    }
  }
}
