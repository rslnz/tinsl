import type { AtmosphereLayer } from "../../shared/index.js";
import {
  DYNAMIC_DEFAULTS,
  FOG_DEFAULTS,
  fogOn,
  windChances,
  windSettings,
} from "../../shared/widget/atmosphere-presets.js";
import { createCanvas } from "../canvas.js";
import { hexToRgb, noise, num } from "../math.js";
import { type FogBuffer, lruGet, lruSet, type RenderContext } from "../render-cache.js";
import { clipScale } from "./area.js";
import { collectNearby, createFogGrid, fogWindStep, sampleFogGrid } from "./fog-wind.js";
import type { AtmoConfig } from "./simulation.js";
import { background, type Current, velocity } from "./wind.js";

const FIELD_SIZE = 256;
const FIELD_STRIDE = FIELD_SIZE + 1;
const MAX_GUST_TEXELS = 24;
const fogFields = new Map<boolean, Uint8ClampedArray>();

export function hasFogMotion(layer: AtmosphereLayer): boolean {
  const { gusts, swirl } = windSettings(layer);
  const base = layer.dynamicWind
    ? windChances(layer).calm < 100 && (layer.windLimit ?? DYNAMIC_DEFAULTS.windLimit)
    : layer.wind;
  const wind = !!(base || gusts || swirl);
  return (
    fogOn(layer) &&
    (layer.haze ?? FOG_DEFAULTS.haze) > 0 &&
    !!(wind || (layer.turbulence ?? FOG_DEFAULTS.turbulence))
  );
}

// A still mask can outlive many particle frames. A moving mask follows the actual timestamp.
export function fogSampleTime(layer: AtmosphereLayer, seconds: number): number {
  return hasFogMotion(layer) ? seconds : 0;
}

// Wrap the noise lattice so the edges of a drifting tile always meet.
function tileNoise(x: number, y: number, n: number) {
  const i = Math.floor(x),
    j = Math.floor(y);
  const fx = x - i,
    fy = y - j;
  const u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy);
  const left = i % n,
    right = (i + 1) % n;
  const top = (j % n) * n,
    bottom = ((j + 1) % n) * n;
  const seed = n * 379;
  const first = noise(top + left, seed) * (1 - u) + noise(top + right, seed) * u;
  const second = noise(bottom + left, seed) * (1 - u) + noise(bottom + right, seed) * u;
  return first * (1 - v) + second * v;
}

// Only the tint changes while dragging the color picker.
function cloudAlphaField(dense: boolean) {
  const existing = fogFields.get(dense);
  if (existing) return existing;
  const size = FIELD_SIZE;
  const fieldAlpha = new Uint8ClampedArray(FIELD_STRIDE * FIELD_STRIDE);
  for (let i = 0; i < size * size; i++) {
    const row = Math.floor(i / size);
    const x = (i % size) / size,
      y = row / size;
    const a = x + 0.14 * tileNoise(5 * x, 5 * y, 5),
      bent = y + 0.12 * tileNoise(6 * x, 6 * y, 6);
    let value = 0;
    for (let n = 4; n <= 64; n *= 2) value += ((tileNoise(a * n, bent * n, n) - 0.5) * 4) / n;
    const alpha = dense
      ? Math.max(0, Math.min(1, 0.35 + value * 1.35))
      : Math.max(0, 0.13 + value * 0.33);
    fieldAlpha[i + row] = 255 * alpha;
  }

  // Repeat the first row and column so bilinear reads wrap with one index calculation.
  for (let row = 0; row < size; row++) {
    const start = row * FIELD_STRIDE;
    fieldAlpha[start + size] = fieldAlpha[start] ?? 0;
  }

  fieldAlpha.copyWithin(size * FIELD_STRIDE, 0, FIELD_STRIDE);
  fogFields.set(dense, fieldAlpha);
  return fieldAlpha;
}

// Bilinear sampling lets the cloud edges travel by fractions of a texel.
function sampleTexel(data: Uint8ClampedArray, x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y);
  const u = x - i,
    v = y - j;
  const mask = FIELD_SIZE - 1;
  const top = (j & mask) * FIELD_STRIDE + (i & mask);
  const bottom = top + FIELD_STRIDE;
  const first = (data[top] ?? 0) * (1 - u) + (data[top + 1] ?? 0) * u;
  const second = (data[bottom] ?? 0) * (1 - u) + (data[bottom + 1] ?? 0) * u;
  return first * (1 - v) + second * v;
}

function fogBuffer(rc: RenderContext, layerId: string) {
  const scale = Math.min(
    1,
    Math.sqrt(57600 / (rc.width * rc.height)),
    640 / Math.max(rc.width, rc.height),
  );
  const width = Math.max(1, Math.ceil(rc.width * scale)),
    height = Math.max(1, Math.ceil(rc.height * scale));
  const key = `${layerId}:${width}x${height}`;
  const saved = lruGet(rc.cache.fog, key);
  if (saved) return saved;

  const surface = createCanvas(width, height);
  if (!surface) return;
  const { canvas, ctx } = surface;
  const buffer: FogBuffer = { canvas, ctx, pixels: ctx.createImageData(width, height) };
  lruSet(rc.cache.fog, key, buffer, 8);
  return buffer;
}

function fillRgb(data: Uint8ClampedArray, color: string) {
  const [r, g, b] = hexToRgb(color, [235, 246, 255]);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
}

const SINE_COUNT = 4096;
const SINE_STEP = SINE_COUNT / (2 * Math.PI);
const sine = Float32Array.from({ length: SINE_COUNT + 1 }, (_, i) =>
  Math.sin((i % SINE_COUNT) / SINE_STEP),
);

// Only the instantaneous cloud shape tolerates interpolation. Particle
// positions integrate over time and must keep the original arithmetic.
export function fogSine(angle: number): number {
  const scaled = angle * SINE_STEP;
  const whole = Math.floor(scaled);
  const index = whole & (SINE_COUNT - 1);
  const a = sine[index] ?? 0;
  const b = sine[index + 1] ?? 0;
  return a + (b - a) * (scaled - whole);
}

function cloudPattern(cfg: AtmoConfig, w: AtmosphereLayer, t: number, scale: number) {
  const alpha = cloudAlphaField(w.fogMode === "fog");
  const unit = FIELD_SIZE / (Math.max(120, Math.min(cfg.width, cfg.height)) * scale * 1.8);
  const turbulence = num(w.turbulence, FOG_DEFAULTS.turbulence, 0, 100) / 100;
  // A soft limit keeps low settings responsive and avoids folding the texture at full strength.
  const billow = turbulence / Math.sqrt(1 + 3 * turbulence * turbulence);
  const detail = Math.min(1, scale);
  const stretch = 1 + 0.65 * detail;
  const gust = 0.22 * detail * unit;
  const limit = (gust / MAX_GUST_TEXELS) ** 2;

  const drift = background(cfg.wind, t).offset * unit;
  const originX = noise(21, cfg.seed) * FIELD_SIZE - drift,
    originY = noise(31, cfg.seed) * FIELD_SIZE;
  const phase = noise(12, cfg.seed) * Math.PI * 2;
  const clock = t * (0.52 + billow) + phase;

  return (px: number, py: number, vx: number, vy: number) => {
    // Limit the combined displacement locally. Distant gusts must not slow the whole layer.
    const vertical = vy * stretch;
    const speedSq = vx * vx + vertical * vertical;
    const shift = speedSq ? gust / Math.sqrt(1 + speedSq * limit) : 0;
    const x = originX + px * unit - vx * shift;
    const v = originY + py * unit * stretch - vertical * shift;
    let u = x;
    let z = v;
    if (billow > 0) {
      // Fine cloud detail should ride broad waves instead of shrinking their wavelength.
      const waveX = x * detail;
      const waveY = v * detail;
      const a = waveX * 0.058 + clock + 0.9 * fogSine(0.038 * waveY + phase),
        d = waveY * 0.049 - clock * 0.73 + 0.85 * fogSine(0.064 * waveX);
      const sum = fogSine(a + d);
      const difference = fogSine(a - d);
      u = x + billow * 11.5 * (sum + difference);
      z = v - billow * 14.5 * (sum - difference);
    }

    const coarse = sampleTexel(alpha, u, z);
    const fine = sampleTexel(alpha, 1.47 * x - 0.6 * (u - x) + 67, 1.38 * v - 0.8 * (z - v));
    return 0.6 * coarse + 0.4 * fine;
  };
}

function fogCrop(ctx: CanvasRenderingContext2D, cfg: AtmoConfig, image: ImageData) {
  if (ctx.imageSmoothingEnabled && ctx.imageSmoothingQuality !== "low") return;
  const scale = clipScale(ctx);
  // Downsampling can pull samples from beyond the padded rectangle.
  if (!scale || scale * cfg.width < image.width || scale * cfg.height < image.height) return;

  const { left, top, width, height } = cfg.wind;
  const dx = cfg.width / image.width;
  const dy = cfg.height / image.height;
  // Include the bilinear footprint, antialiasing and fractional offsets at the clip.
  const pad = 4;
  return {
    startX: Math.max(0, Math.floor(left / dx) - pad),
    startY: Math.max(0, Math.floor(top / dy) - pad),
    endX: Math.min(image.width, Math.ceil((left + width) / dx) + pad),
    endY: Math.min(image.height, Math.ceil((top + height) / dy) + pad),
  };
}

function paintDirect(
  { data, width, height }: ImageData,
  field: Current[],
  colStep: number,
  rowStep: number,
  alpha: ReturnType<typeof cloudPattern>,
  crop: ReturnType<typeof fogCrop> = { startX: 0, startY: 0, endX: width, endY: height },
) {
  const { startX, startY, endX, endY } = crop;
  const nearby: Current[] = [];
  // Only crowded fields benefit from pruning distant gusts in strips.
  const span = field.length < 4 ? width : 32;
  for (let first = startX; first < endX; first += span) {
    const last = Math.min(first + span, endX);
    const left = first * colStep,
      right = (last - 1) * colStep;
    // Test both edges against the same horizontal cutoff as velocity().
    const active =
      span >= width
        ? field
        : field.filter((c) => (left - c.x) / c.reach < 2.5 && (right - c.x) / c.reach > -2.5);
    for (let row = startY; row < endY; row++) {
      const py = row * rowStep;
      const hasNearby = collectNearby(active, py, nearby);
      const rowBase = row * width;
      for (let col = first; col < last; col++) {
        const px = col * colStep;
        const flow = hasNearby ? velocity(0, nearby, px, py) : undefined;
        data[4 * (rowBase + col) + 3] = alpha(px, py, flow?.vx ?? 0, flow?.vy ?? 0);
      }
    }
  }
}

function paintFog(
  buffer: FogBuffer,
  cfg: AtmoConfig,
  w: AtmosphereLayer,
  t: number,
  field: Current[],
  crop: ReturnType<typeof fogCrop>,
) {
  const { data, width, height } = buffer.pixels;
  const dx = cfg.width / width;
  const dy = cfg.height / height;
  const scale = num(w.fogScale, FOG_DEFAULTS.fogScale, 25, 250) / 100;
  const alpha = cloudPattern(cfg, w, t, scale);
  const step = fogWindStep(cfg.wind, Math.max(dx, dy));
  if (!field.length || step === 1) {
    return paintDirect(buffer.pixels, field, dx, dy, alpha, crop);
  }

  if (buffer.grid?.step !== step) buffer.grid = createFogGrid(width, step);
  sampleFogGrid(buffer.grid, field, dx, dy, height, (x, y, vx, vy) => {
    data[4 * (y * width + x) + 3] = alpha(x * dx, y * dy, vx, vy);
  });
}

function fogCacheKey(cfg: AtmoConfig, w: AtmosphereLayer): string {
  const { wind } = cfg;
  const rangeKey = wind.range
    ? `${wind.range.limit}:${wind.range.period}:${wind.range.hold}:${w.windCalm ?? ""}:${w.windStrong ?? ""}`
    : "";
  const gustKey = wind.gusts || wind.swirl ? JSON.stringify(wind.ranges) : "";
  return `${cfg.seed}|${cfg.width}x${cfg.height}|${wind.left},${wind.top},${wind.width}x${wind.height}|${wind.speed}|${wind.gusts}|${wind.swirl}|${rangeKey}|${gustKey}|${w.fogMode ?? ""}|${w.fogScale ?? ""}|${w.turbulence ?? ""}`;
}

export function drawFog(
  rc: RenderContext,
  cfg: AtmoConfig,
  w: AtmosphereLayer,
  color: string,
  field: Current[],
) {
  const haze = num(w.haze, FOG_DEFAULTS.haze, 0, 100);
  if (!haze) return;
  const buffer = fogBuffer(rc, w.id);
  if (!buffer) return;

  const crop = w.clipPath?.length ? fogCrop(rc.ctx, cfg, buffer.pixels) : undefined;
  const key = fogCacheKey(cfg, w) + (crop ? "|crop" : "");
  const time = fogSampleTime(w, rc.seconds);
  const alphaFresh = buffer.key === key && buffer.time === time;
  const colorFresh = buffer.color === color;
  if (!alphaFresh || !colorFresh) {
    if (!colorFresh) {
      fillRgb(buffer.pixels.data, color);
      buffer.color = color;
    }

    if (!alphaFresh) {
      paintFog(buffer, cfg, w, time, field, crop);
      buffer.key = key;
      buffer.time = time;
    }

    buffer.ctx.putImageData(buffer.pixels, 0, 0);
  }

  const { ctx } = rc;
  ctx.save();
  ctx.globalAlpha = cfg.baseOpacity * Math.sqrt(haze / 100);
  ctx.drawImage(buffer.canvas, 0, 0, cfg.width, cfg.height);
  ctx.restore();
}
