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
import type { AtmoConfig } from "./simulation.js";
import { background, type Current, velocity } from "./wind.js";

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
  const at = (a: number, b: number) => noise((a % n) + (b % n) * n, n * 379);
  const top = at(i, j) * (1 - u) + at(i + 1, j) * u;
  const bottom = at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u;
  return top * (1 - v) + bottom * v;
}

// Only the tint changes while dragging the color picker.
function cloudAlphaField(dense: boolean) {
  const existing = fogFields.get(dense);
  if (existing) return existing;
  const size = 256;
  const fieldAlpha = new Uint8ClampedArray(size * size);
  for (let i = 0; i < size * size; i++) {
    const x = (i % size) / size,
      y = Math.floor(i / size) / size;
    const a = x + 0.14 * tileNoise(5 * x, 5 * y, 5),
      bent = y + 0.12 * tileNoise(6 * x, 6 * y, 6);
    let value = 0;
    for (let n = 4; n <= 64; n *= 2) value += ((tileNoise(a * n, bent * n, n) - 0.5) * 4) / n;
    const alpha = dense
      ? Math.max(0, Math.min(1, 0.35 + value * 1.35))
      : Math.max(0, 0.13 + value * 0.33);
    fieldAlpha[i] = 255 * alpha;
  }

  fogFields.set(dense, fieldAlpha);
  return fieldAlpha;
}

// Bilinear sampling lets the cloud edges travel by fractions of a texel.
function sampleTexel(data: Uint8ClampedArray, x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y);
  const u = x - i,
    v = y - j;
  const a = i & 255,
    b = (i + 1) & 255,
    top = (j & 255) * 256,
    bottom = ((j + 1) & 255) * 256;
  const first = (data[top + a] ?? 0) * (1 - u) + (data[top + b] ?? 0) * u;
  const second = (data[bottom + a] ?? 0) * (1 - u) + (data[bottom + b] ?? 0) * u;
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

function collectNearby(field: Current[], py: number, out: Current[]): boolean {
  out.length = 0;
  for (const e of field) {
    if (Math.abs(py - e.y) < e.radius * 2.5) out.push(e);
  }

  return out.length > 0;
}

function paintFog(
  image: ImageData,
  cfg: AtmoConfig,
  w: AtmosphereLayer,
  t: number,
  field: Current[],
) {
  const { data, width, height } = image;
  const alpha = cloudAlphaField(w.fogMode === "fog");
  const scale = num(w.fogScale, FOG_DEFAULTS.fogScale, 25, 250) / 100;
  const unit = 256 / (Math.max(120, Math.min(cfg.width, cfg.height)) * scale * 1.8);
  const billow = num(w.turbulence, FOG_DEFAULTS.turbulence, 0, 100) / 100;
  const drift = background(cfg.wind, t).offset * unit;
  const originX = noise(21, cfg.seed) * 256 - drift,
    originY = noise(31, cfg.seed) * 256;
  const phase = noise(12, cfg.seed) * Math.PI * 2;
  const clock = t * (0.52 + billow) + phase;
  const colStep = cfg.width / width;
  const rowStep = cfg.height / height;
  const nearby: Current[] = [];

  function pixelAlpha(px: number, py: number, y: number, rowWave: number) {
    const flow = nearby.length ? velocity(0, nearby, px, py, "fog") : undefined;
    const x = originX + (px - (flow?.vx ?? 0) * 0.22) * unit;
    const v = flow ? y - flow.vy * 0.22 * unit * 1.65 : y;
    let u = x;
    let z = v;
    if (billow > 0) {
      // Sum and difference yield both roll components with two sine calls per pixel.
      const a = x * 0.058 + clock + (flow ? 0.9 * Math.sin(0.038 * v + phase) : rowWave),
        d = v * 0.049 - clock * 0.73 + 0.85 * Math.sin(0.064 * x);
      const sum = Math.sin(a + d);
      const difference = Math.sin(a - d);
      u = x + billow * 11.5 * (sum + difference);
      z = v - billow * 14.5 * (sum - difference);
    }

    const coarse = sampleTexel(alpha, u, z);
    const fine = sampleTexel(alpha, 1.47 * x - 0.6 * (u - x) + 67, 1.38 * v - 0.8 * (z - v));
    return 0.6 * coarse + 0.4 * fine;
  }

  for (let row = 0; row < height; row++) {
    const py = row * rowStep;
    const y = originY + py * unit * 1.65;
    const hasNearby = field.length > 0 && collectNearby(field, py, nearby);
    const rowWave = hasNearby || billow <= 0 ? 0 : 0.9 * Math.sin(0.038 * y + phase);
    const rowBase = row * width;
    for (let col = 0; col < width; col++) {
      data[4 * (rowBase + col) + 3] = pixelAlpha(col * colStep, py, y, rowWave);
    }
  }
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

  const key = fogCacheKey(cfg, w);
  const time = fogSampleTime(w, rc.seconds);
  const alphaFresh = buffer.key === key && buffer.time === time;
  const colorFresh = buffer.color === color;
  if (!alphaFresh || !colorFresh) {
    if (!colorFresh) {
      fillRgb(buffer.pixels.data, color);
      buffer.color = color;
    }

    if (!alphaFresh) {
      paintFog(buffer.pixels, cfg, w, time, field);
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
