import type { AtmosphereWidget } from "../../shared/index.js";
import { FOG_DEFAULTS } from "../../shared/widget/atmosphere-presets.js";
import { hexToRgb, lruGet, lruSet, noise, num, type RenderContext } from "../math.js";
import { opacityField, sample } from "./density.js";

import { type AtmoConfig, background, type Current, velocity } from "./wind.js";

function fogBuffer(rc: RenderContext) {
  const scale = Math.min(
    1,
    Math.sqrt(57600 / (rc.width * rc.height)),
    640 / Math.max(rc.width, rc.height),
  );
  const width = Math.ceil(rc.width * scale),
    height = Math.ceil(rc.height * scale);
  const key = `${width}x${height}`;
  const saved = lruGet(rc.cache.fog, key);
  if (saved) return saved;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const buffer = { canvas, ctx, pixels: ctx.createImageData(width, height) };
  lruSet(rc.cache.fog, key, buffer, 8);
  return buffer;
}

function paintFog(
  image: ImageData,
  cfg: AtmoConfig,
  w: AtmosphereWidget,
  color: string,
  t: number,
  field: Current[],
) {
  const { data, width, height } = image;
  const [r, g, b] = hexToRgb(color, [235, 246, 255]);
  const alpha = opacityField(w.fogMode === "fog");
  const scale = num(w.fogScale, FOG_DEFAULTS.fogScale, 25, 250) / 100;
  const unit = 256 / (Math.max(120, Math.min(cfg.width, cfg.height)) * scale * 1.8);
  const billow = num(w.turbulence, FOG_DEFAULTS.turbulence, 0, 100) / 100;
  const drift = background(cfg.wind, t).offset * unit;
  const originX = noise(21, cfg.seed) * 256 - drift,
    originY = noise(31, cfg.seed) * 256;
  const phase = noise(12, cfg.seed) * Math.PI * 2;
  const clock = t * (0.52 + billow) + phase;

  for (let row = 0; row < height; row++) {
    const y = originY + ((row * cfg.height) / height) * unit * 1.65;
    const py = (row * cfg.height) / height;
    const nearby = field.filter((e) => Math.abs(py - e.y) < e.radius * 2.5);
    for (let col = 0; col < width; col++) {
      const px = (col * cfg.width) / width;
      const flow = nearby.length ? velocity(0, nearby, px, py) : undefined;
      const x = originX + (px - (flow?.vx ?? 0) * 0.22) * unit;
      const v = y - (flow?.vy ?? 0) * 0.22 * unit * 1.65;
      // A pair of local rolls changes the shape inside each moving bank.
      const a = x * 0.058 + clock + 0.9 * Math.sin(0.038 * v + phase),
        d = v * 0.049 - clock * 0.73 + 0.85 * Math.sin(0.064 * x);
      const u = x + billow * 23 * Math.sin(a) * Math.cos(d);
      const z = v - billow * 29 * Math.cos(a) * Math.sin(d);
      const i = 4 * (row * width + col);
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      const coarse = sample(alpha, u, z);
      const fine = sample(alpha, 1.47 * x - 0.6 * (u - x) + 67, 1.38 * v - 0.8 * (z - v));
      data[i + 3] = 0.6 * coarse + 0.4 * fine;
    }
  }
}

export function drawFog(
  rc: RenderContext,
  cfg: AtmoConfig,
  w: AtmosphereWidget,
  color: string,
  field: Current[],
) {
  const haze = num(w.haze, FOG_DEFAULTS.haze, 0, 100);
  if (!haze) return;
  const buffer = fogBuffer(rc);
  if (!buffer) return;
  paintFog(buffer.pixels, cfg, w, color, rc.seconds, field);
  buffer.ctx.putImageData(buffer.pixels, 0, 0);
  const { ctx } = rc;
  ctx.save();
  ctx.globalAlpha = cfg.baseOpacity * Math.sqrt(haze / 100);
  ctx.drawImage(buffer.canvas, 0, 0, cfg.width, cfg.height);
  ctx.restore();
}
