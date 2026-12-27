import { pointBounds } from "../shared/geometry/points.js";
import type { CutoutMask } from "../shared/widget/cutouts.js";
import type { Point2D } from "../shared/widget/schema.js";
import type { Textures } from "../shared/widget/textures.js";
import { createCanvas, shiftPoints, tracePath2D } from "./canvas.js";
import { drawCutoutMask } from "./cutout-mask.js";
import { hexToRgb, noise } from "./math.js";
import { MAX_TEXTURE_PIXELS, type RenderContext, SOFT_MASK_PIXELS } from "./render-cache.js";
import { type Coverage, textureCoverage, usesPolygon } from "./texture-coverage.js";
import { frostVein, iceFacets, textureMark } from "./texture-marks.js";

interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

function boundsOf(points: Point2D[]): Bounds {
  const { left, top, right, bottom } = pointBounds(points);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function seedRandom(seed: number): () => number {
  let state = (seed + 1) | 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

function grain(x: number, y: number, seed: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const hash = i + j * 4129;
  const dx = x - i;
  const dy = y - j;
  const u = dx * dx * (3 - 2 * dx);
  const v = dy * dy * (3 - 2 * dy);
  const a = noise(hash, seed) * (1 - u) + noise(hash + 1, seed) * u;
  const b = noise(hash + 4129, seed) * (1 - u) + noise(hash + 4130, seed) * u;
  return a * (1 - v) + b * v;
}

function fieldCanvases(width: number, height: number) {
  const veil = createCanvas(width, height);
  const mask = createCanvas(width, height);
  if (!veil || !mask) return undefined;

  return { veil: veil.canvas, mask: mask.canvas, veilCtx: veil.ctx, maskCtx: mask.ctx };
}

function opacityField(
  bounds: Bounds,
  value: Textures,
  coverage: Coverage,
  size: number,
): { veil: HTMLCanvasElement; mask: HTMLCanvasElement } | undefined {
  const { width, height } = bounds;
  const resolution = Math.min(1, 224 / Math.max(width, height));
  const field = fieldCanvases(Math.ceil(width * resolution), Math.ceil(height * resolution));
  if (!field) return;
  const { veil, mask, veilCtx, maskCtx } = field;
  const base = veilCtx.createImageData(veil.width, veil.height);
  const alpha = maskCtx.createImageData(mask.width, mask.height);
  const [r, g, b] = hexToRgb(value.color);
  const amount = (value.density / 100) ** 0.7;
  const roughness = value.roughness / 100;
  for (let row = 0; row < veil.height; row++) {
    for (let col = 0; col < veil.width; col++) {
      const x = ((col + 0.5) / veil.width) * width;
      const y = ((row + 0.5) / veil.height) * height;
      const broad = grain(x / size, y / size, value.seed);
      const fine = grain((x * 4) / size, (y * 4) / size, value.seed + 239);
      const edge = coverage(x, y);
      const mottled = 0.93 + roughness * (broad * 1.1 + fine * 0.28 - 0.56);
      const buildup = Math.min(1, edge ** 0.72 * mottled);
      const index = (row * veil.width + col) * 4;
      const shimmer = 0.8 + broad * 0.27 + fine * 0.08;
      base.data[index] = r * shimmer;
      base.data[index + 1] = g * shimmer;
      base.data[index + 2] = b * shimmer;
      base.data[index + 3] = 255 * buildup * amount * (value.profile === "frost" ? 0.86 : 0.48);
      alpha.data[index + 3] = 255 * buildup * amount;
    }
  }

  veilCtx.putImageData(base, 0, 0);
  maskCtx.putImageData(alpha, 0, 0);
  return { veil, mask };
}

function frostCrystals(
  ctx: CanvasRenderingContext2D,
  bounds: Bounds,
  value: Textures,
  coverage: Coverage,
  size: number,
  random: () => number,
): void {
  const { width, height } = bounds;
  const repeats = Math.min(3800, Math.ceil((width * height * 5) / size ** 2));
  ctx.strokeStyle = value.color;
  ctx.lineCap = "round";
  for (let i = 0; i < repeats; i++) {
    const x = random() * width;
    const y = random() * height;
    const edge = coverage(x, y);
    if (edge < 0.01) continue;

    const cluster = grain((x * 1.5) / size, (y * 1.5) / size, value.seed + 771);
    if (random() > edge ** 0.35 * (0.25 + cluster * 0.75)) continue;

    const dx = coverage(x - 1, y) - coverage(x + 1, y);
    const dy = coverage(x, y - 1) - coverage(x, y + 1);
    const heading =
      Math.abs(dx) + Math.abs(dy) > 0.001 ? Math.atan2(dy, dx) : random() * Math.PI * 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(heading + (random() - 0.5) * 1.45);
    const length = size * (0.12 + random() ** 2 * 0.6);
    ctx.lineWidth = (0.32 + random() * 0.52) / length;
    ctx.globalAlpha = 0.24 + random() * 0.65;
    ctx.scale(length, length);
    frostVein(ctx, value.roughness / 100, random);
    ctx.restore();
  }
}

function frozenSurface(
  ctx: CanvasRenderingContext2D,
  bounds: Bounds,
  value: Textures,
  coverage: Coverage,
  size: number,
  random: () => number,
): boolean {
  const field = opacityField(bounds, value, coverage, size);
  if (!field) return false;

  const { width, height } = bounds;
  if (value.profile === "frost") {
    frostCrystals(ctx, bounds, value, coverage, size, random);
  } else {
    iceFacets(ctx, width, height, size * 1.35, value, random);
  }

  ctx.save();
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(field.mask, 0, 0, width, height);
  ctx.globalCompositeOperation = "destination-over";
  ctx.drawImage(field.veil, 0, 0, width, height);
  ctx.restore();
  return true;
}

function scatteredMarks(
  ctx: CanvasRenderingContext2D,
  bounds: Bounds,
  value: Textures,
  coverage: Coverage,
  sceneScale: number,
  random: () => number,
): void {
  const { width, height } = bounds;
  const spacing = value.profile === "fog" ? 1150 : 760;
  const density = value.density / 100;
  const amount = (width * height) / sceneScale ** 2 / spacing + 60;
  let count = Math.min(4000, amount * density);
  if (value.profile === "dust" || value.profile === "scratches") {
    const maximum = amount * (value.profile === "dust" ? 8 : 1.25);
    count = Math.min(4000, maximum) * density ** 2;
  }

  for (let i = 0; i < count; i++) {
    const x = random() * width;
    const y = random() * height;
    const alpha = coverage(x, y);
    const markSeed = Math.floor(random() * 0xffffffff);
    if (alpha > 0.005) textureMark(ctx, value, x, y, sceneScale, alpha, seedRandom(markSeed));
  }
}

function rasterize(
  bounds: Bounds,
  points: Point2D[],
  value: Textures,
  density: number,
): HTMLCanvasElement | undefined {
  const { width, height } = bounds;
  const surface = createCanvas(Math.ceil(width * density), Math.ceil(height * density));
  if (!surface) return undefined;
  const { canvas, ctx } = surface;

  ctx.scale(canvas.width / width, canvas.height / height);
  const random = seedRandom(value.seed);
  const sceneScale = Math.max(0.34, Math.min(2.5, Math.sqrt((width * height) / 235000)));
  const coverage = textureCoverage(points, value, width, height);
  if (value.profile === "frost" || value.profile === "ice") {
    const size = Math.max(4, (30 * sceneScale * value.scale) / 100);
    if (!frozenSurface(ctx, bounds, value, coverage, size, random)) return;
  } else {
    scatteredMarks(ctx, bounds, value, coverage, sceneScale, random);
  }

  return canvas;
}

function rasterResolution(ctx: CanvasRenderingContext2D, { width, height }: Bounds) {
  const transform = ctx.getTransform();
  const zoom = Math.max(Math.hypot(transform.a, transform.b), Math.hypot(transform.c, transform.d));
  return Math.min(
    Math.max(1, Math.ceil(zoom * 2) / 2),
    Math.sqrt(MAX_TEXTURE_PIXELS / (width * height)),
    2048 / Math.max(width, height),
  );
}

export function drawTextures(
  { ctx, cache }: RenderContext,
  value: Textures,
  pts: Point2D[],
  masks?: CutoutMask[],
): void {
  if (pts.length < 3 || value.opacity <= 0 || value.density <= 0) return;

  const bounds = boundsOf(pts);
  const { x, y, width, height } = bounds;
  if (width <= 0 || height <= 0) return;

  const resolution = rasterResolution(ctx, bounds);
  const local = shiftPoints(pts, -x, -y);
  const cutouts = (masks ?? [])
    .filter(({ softness }) => softness < 100)
    .map(
      ({ points, softness }): CutoutMask => ({
        points: shiftPoints(points, -x, -y),
        softness,
      }),
    );
  const maskKey = cutouts.length ? JSON.stringify([width, height, resolution, cutouts]) : "";
  const raster = cachedTexture(cache, bounds, local, value, resolution, maskKey, cutouts);
  if (!raster) return;

  ctx.save();
  ctx.clip(tracePath2D(pts, true), "evenodd");
  ctx.globalAlpha *= value.opacity / 100;
  ctx.drawImage(raster, x, y, width, height);
  ctx.restore();
}

function cachedTexture(
  cache: RenderContext["cache"],
  bounds: Bounds,
  local: Point2D[],
  value: Textures,
  resolution: number,
  maskKey: string,
  cutouts: CutoutMask[],
): HTMLCanvasElement | undefined {
  const { width, height } = bounds;
  const key = JSON.stringify([
    resolution,
    width,
    height,
    { ...value, opacity: 0, cutouts: undefined },
    usesPolygon(value) ? local : null,
  ]);
  const material = () =>
    cache.textures.getOrCreate(key, () => rasterize(bounds, local, value, resolution));
  if (!cutouts.length) return material();

  // A composite can outlive its material. Never cache a partial mask when
  // a temporary canvas is unavailable; the next draw should retry it.
  let fallback: HTMLCanvasElement | undefined;
  const result = cache.composites.getOrCreate(key + maskKey, () => {
    const raster = material();
    if (!raster) return;
    const surface = createCanvas(raster.width, raster.height);
    fallback = surface?.canvas ?? raster;
    if (!surface || !applyCutouts(surface.ctx, cache, raster, bounds, cutouts)) return;
    return surface.canvas;
  });
  return result ?? fallback;
}

function applyCutouts(
  ctx: CanvasRenderingContext2D,
  cache: RenderContext["cache"],
  raster: HTMLCanvasElement,
  bounds: Bounds,
  cutouts: CutoutMask[],
): boolean {
  ctx.drawImage(raster, 0, 0);
  ctx.globalCompositeOperation = "destination-out";

  const scaleX = raster.width / bounds.width;
  const scaleY = raster.height / bounds.height;
  const soft: CutoutMask[] = [];
  for (const cut of cutouts) {
    if (cut.softness > 0) {
      soft.push(cut);
      continue;
    }

    ctx.fill(tracePath2D(cut.points, true, scaleX, scaleY), "evenodd");
  }

  if (!soft.length) return true;
  const scale = Math.min(1, Math.sqrt(SOFT_MASK_PIXELS / (raster.width * raster.height)));
  const size = {
    width: Math.max(1, Math.ceil(raster.width * scale)),
    height: Math.max(1, Math.ceil(raster.height * scale)),
  };
  return drawCutoutMask(ctx, cache, soft, size, bounds, [0, 0, raster.width, raster.height]);
}
