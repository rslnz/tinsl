import type { Point2D } from "../shared/widget/schema.js";

export interface PixelGrid {
  left: number;
  top: number;
  width: number;
  height: number;
  scaleX: number;
  scaleY: number;
}

interface ClipEdges {
  top: boolean;
  right: boolean;
  bottom: boolean;
  left: boolean;
}

export const NO_CLIP: ClipEdges = { top: false, right: false, bottom: false, left: false };

interface EdtScratch {
  line: Float32Array;
  out: Float32Array;
  v: Int32Array;
  z: Float32Array;
}

function edt1d(
  f: Float32Array,
  out: Float32Array,
  n: number,
  w: number,
  v: Int32Array,
  z: Float32Array,
): void {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;

  for (let q = 1; q < n; q++) {
    const fq = f[q] ?? 0;
    let vk = v[k] ?? 0;
    let s = ((fq - (f[vk] ?? 0)) / w + q * q - vk * vk) / (2 * (q - vk));

    while (s <= (z[k] ?? -Infinity)) {
      k--;
      vk = v[k] ?? 0;
      s = ((fq - (f[vk] ?? 0)) / w + q * q - vk * vk) / (2 * (q - vk));
    }

    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }

  k = 0;
  for (let q = 0; q < n; q++) {
    while ((z[k + 1] ?? Infinity) < q) k++;
    const vk = v[k] ?? 0;
    const d = q - vk;
    out[q] = w * d * d + (f[vk] ?? 0);
  }
}

function edtColumns(
  data: Uint8ClampedArray,
  tmp: Float32Array,
  width: number,
  height: number,
  wy: number,
  inf: number,
  scratch: EdtScratch,
  clip: ClipEdges,
): void {
  const { line, out, v, z } = scratch;
  const topVal = clip.top ? inf : 0;
  const bottomVal = clip.bottom ? inf : 0;

  for (let col = 0; col < width; col++) {
    line[0] = topVal;
    line[height + 1] = bottomVal;
    for (let row = 0; row < height; row++) {
      line[row + 1] = (data[(row * width + col) * 4 + 3] ?? 0) >= 128 ? inf : 0;
    }

    edt1d(line, out, height + 2, wy, v, z);
    for (let row = 0; row < height; row++) tmp[row * width + col] = out[row + 1] ?? 0;
  }
}

function edtRows(
  tmp: Float32Array,
  distances: Float32Array,
  width: number,
  height: number,
  wx: number,
  inf: number,
  scratch: EdtScratch,
  clip: ClipEdges,
): void {
  const { line, out, v, z } = scratch;
  const leftVal = clip.left ? inf : 0;
  const rightVal = clip.right ? inf : 0;

  for (let row = 0; row < height; row++) {
    const base = row * width;
    line[0] = leftVal;
    line[width + 1] = rightVal;
    for (let col = 0; col < width; col++) line[col + 1] = tmp[base + col] ?? 0;
    edt1d(line, out, width + 2, wx, v, z);
    for (let col = 0; col < width; col++) distances[base + col] = out[col + 1] ?? 0;
  }
}

export function edtDistances(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  scaleX: number,
  scaleY: number,
  reach: number,
  clip: ClipEdges = NO_CLIP,
): Float32Array {
  const maxDim = Math.max(width, height) + 2;
  const scratch: EdtScratch = {
    line: new Float32Array(maxDim),
    out: new Float32Array(maxDim),
    v: new Int32Array(maxDim),
    z: new Float32Array(maxDim + 1),
  };

  const tmp = new Float32Array(width * height);
  const distances = new Float32Array(width * height);
  const inf = (reach + 1) ** 2;

  edtColumns(data, tmp, width, height, 1 / (scaleY * scaleY), inf, scratch, clip);
  edtRows(tmp, distances, width, height, 1 / (scaleX * scaleX), inf, scratch, clip);

  return distances;
}

export function featherDistances(points: Point2D[], grid: PixelGrid, reach: number): Float32Array {
  const distances = new Float32Array(grid.width * grid.height).fill(reach ** 2);
  for (const [index, start] of points.entries()) {
    const end = points[(index + 1) % points.length] ?? start;
    markEdge(distances, grid, start, end, reach);
  }

  return distances;
}

function markEdge(
  distances: Float32Array,
  grid: PixelGrid,
  start: Point2D,
  end: Point2D,
  reach: number,
): void {
  const { left, top, width, height, scaleX, scaleY } = grid;
  const [x, y] = start[1] <= end[1] ? start : end;
  const [endX, endY] = start[1] <= end[1] ? end : start;
  const dx = endX - x;
  const dy = endY - y;
  const lengthSquared = dx ** 2 + dy ** 2;
  if (lengthSquared === 0) return;

  const firstRow = Math.max(0, Math.ceil((y - reach) * scaleY - top - 0.5));
  const lastRow = Math.min(height - 1, Math.floor((endY + reach) * scaleY - top - 0.5));

  for (let row = firstRow; row <= lastRow; row++) {
    const py = (row + top + 0.5) / scaleY - y;
    // Restrict each row to the part of the segment close enough to affect it.
    const a = dy === 0 ? x : x + dx * Math.max(0, (py - reach) / dy);
    const b = dy === 0 ? endX : x + dx * Math.min(1, (py + reach) / dy);
    const firstCol = Math.max(0, Math.ceil((Math.min(a, b) - reach) * scaleX - left - 0.5));
    const lastCol = Math.min(width - 1, Math.floor((Math.max(a, b) + reach) * scaleX - left - 0.5));

    for (let col = firstCol; col <= lastCol; col++) {
      const px = (col + left + 0.5) / scaleX - x;
      const t = Math.max(0, Math.min(1, (px * dx + py * dy) / lengthSquared));
      const index = row * width + col;
      distances[index] = Math.min(
        distances[index] ?? reach ** 2,
        (px - t * dx) ** 2 + (py - t * dy) ** 2,
      );
    }
  }
}
