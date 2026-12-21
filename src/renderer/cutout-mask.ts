import type { CutoutMask } from "../shared/widget/cutouts.js";
import type { Point2D } from "../shared/widget/schema.js";
import { lruGet, lruSet, type RenderCache } from "./math.js";

export const MAX_RASTER_PIXELS = 1_500_000;

interface RasterSize {
  width: number;
  height: number;
}

interface PixelGrid extends RasterSize {
  left: number;
  top: number;
  scaleX: number;
  scaleY: number;
}

export function cachedCutoutMask(
  { masks, measureFeather }: RenderCache,
  key: string,
  resolveCutouts: () => CutoutMask[],
  size: RasterSize,
  bounds: RasterSize,
): HTMLCanvasElement | undefined {
  const cached = lruGet(masks, key);
  if (cached) return cached;

  const mask = document.createElement("canvas");
  const scratch = document.createElement("canvas");
  mask.width = scratch.width = size.width;
  mask.height = scratch.height = size.height;
  const ctx = mask.getContext("2d");
  const brush = scratch.getContext("2d", { willReadFrequently: true });
  if (!ctx || !brush) return;

  const alpha = ctx.createImageData(size.width, size.height);
  const scaleX = size.width / bounds.width;
  const scaleY = size.height / bounds.height;
  for (const { points, softness } of resolveCutouts()) {
    const grid = pixelGrid(points, scaleX, scaleY, size);
    if (!grid) continue;
    const { left, top, width, height } = grid;
    const path = new Path2D();
    for (const [x, y] of points) path.lineTo(x * scaleX, y * scaleY);
    path.closePath();
    brush.clearRect(left, top, width, height);
    brush.fill(path, "evenodd");
    const coverage = brush.getImageData(left, top, width, height);
    const reach = measureFeather(points, softness);
    const distances = reach > 0 ? featherDistances(points, grid, reach) : undefined;
    mergeAlpha(alpha, coverage, grid, distances, reach, 1 - softness / 100);
  }

  ctx.putImageData(alpha, 0, 0);
  lruSet(masks, key, mask, 4);
  return mask;
}

function pixelGrid(
  points: Point2D[],
  scaleX: number,
  scaleY: number,
  size: RasterSize,
): PixelGrid | undefined {
  if (points.length < 3) return;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    minX = Math.min(x, minX);
    minY = Math.min(y, minY);
    maxX = Math.max(x, maxX);
    maxY = Math.max(y, maxY);
  }

  const left = Math.max(0, Math.floor(minX * scaleX));
  const top = Math.max(0, Math.floor(minY * scaleY));
  const width = Math.min(size.width, Math.ceil(maxX * scaleX)) - left;
  const height = Math.min(size.height, Math.ceil(maxY * scaleY)) - top;
  if (width > 0 && height > 0) return { left, top, width, height, scaleX, scaleY };
}

function mergeAlpha(
  alpha: ImageData,
  coverage: ImageData,
  grid: PixelGrid,
  distances: Float32Array | undefined,
  reach: number,
  strength: number,
): void {
  const { left, top, width, height } = grid;
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const local = row * width + col;
      const target = ((row + top) * alpha.width + left + col) * 4 + 3;
      const feather = distances
        ? Math.min(1, Math.sqrt(distances[local] ?? reach ** 2) / reach)
        : 1;
      alpha.data[target] = Math.max(
        alpha.data[target] ?? 0,
        (coverage.data[local * 4 + 3] ?? 0) * strength * feather * feather * (3 - 2 * feather),
      );
    }
  }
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
