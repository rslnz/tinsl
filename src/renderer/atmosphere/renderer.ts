import type { AtmosphereLayer } from "../../shared/index.js";
import { DEFAULT_FOG_COLOR, fogOn, particleDrift } from "../../shared/widget/atmosphere-presets.js";
import { buildItemPool, drawAsset, paletteOf, pickIndex } from "../math.js";
import type { AtmoParticle, AtmoSim, PoolItem, RenderContext, Sprite } from "../render-cache.js";
import { clipScale } from "./area.js";
import { flakeSprite } from "./flake-sprites.js";
import { drawFog } from "./fog.js";
import { drawPowder } from "./powder.js";
import {
  type AtmoConfig,
  advanceAtmoSim,
  buildAtmoConfig,
  depthOf,
  edgeOpacity,
} from "./simulation.js";
import { type Current, windField } from "./wind.js";

const SIM_CACHE_LIMIT = 8;
const MIN_PARTICLE_ALPHA = 0.32;
const MAX_RAIN_STRETCH = 1.6;
const STATIC_SHAPES = new Set(["dot", "bubble", "ember", "dust"]);
const FLAT3D_SHAPES = new Set(["confetti", "petal", "leaf"]);

function resolveParticleRotation(cfg: AtmoConfig, p: AtmoParticle, item: PoolItem): number {
  if (!item.image && item.shape === "rain") return Math.atan2(p.vy, p.vx) - Math.PI / 2;
  if (!item.image && item.shape === "sand") return Math.atan2(p.vy, p.vx);
  if (cfg.spin <= 0) return 0;
  return item.image || !STATIC_SHAPES.has(item.shape) ? p.rot : 0;
}

function drawImageParticle(
  ctx: CanvasRenderingContext2D,
  image: NonNullable<PoolItem["image"]>,
  x: number,
  y: number,
  d: number,
  rot: number,
  seconds: number,
): void {
  if (!rot) {
    drawAsset(ctx, image, x, y, d, 0.5, seconds);
    return;
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  drawAsset(ctx, image, 0, 0, d, 0.5, seconds);
  ctx.restore();
}

interface BaseTransform {
  a: number;
  d: number;
  e: number;
  f: number;
  simple: boolean;
}

function drawSpriteParticle(
  ctx: CanvasRenderingContext2D,
  sp: Sprite,
  p: AtmoParticle,
  sRat: number,
  rot: number,
  scaleY: number,
  base: BaseTransform,
): void {
  const transformed = rot !== 0 || Math.abs(scaleY - 1) > 0.01;
  if (!transformed) {
    ctx.drawImage(sp.canvas, p.x + sp.x * sRat, p.y + sp.y * sRat, sp.w * sRat, sp.h * sRat);
    return;
  }

  if (base.simple) {
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    ctx.setTransform(
      base.a * cos,
      base.d * sin,
      -base.a * sin * scaleY,
      base.d * cos * scaleY,
      base.a * p.x + base.e,
      base.d * p.y + base.f,
    );
    ctx.drawImage(sp.canvas, sp.x * sRat, sp.y * sRat, sp.w * sRat, sp.h * sRat);
    ctx.setTransform(base.a, 0, 0, base.d, base.e, base.f);
    return;
  }

  ctx.save();
  ctx.translate(p.x, p.y);
  if (rot) ctx.rotate(rot);
  if (Math.abs(scaleY - 1) > 0.01) ctx.scale(1, scaleY);
  ctx.drawImage(sp.canvas, sp.x * sRat, sp.y * sRat, sp.w * sRat, sp.h * sRat);
  ctx.restore();
}

function drawSingleParticle(
  rc: RenderContext,
  cfg: AtmoConfig,
  p: AtmoParticle,
  item: PoolItem,
  color: string,
  sp: Sprite | null,
  bucketD: number,
  base: BaseTransform,
): void {
  const { ctx, seconds } = rc;
  const depth = depthOf(cfg.jitter, p.nDepth);
  const d = Math.max(2, cfg.size * depth);
  const isDust = !item.image && item.shape === "dust";
  const dustShimmer = isDust
    ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(seconds * (0.9 + depth * 0.9) + p.phase))
    : 1;
  const radius = item.image ? (d * item.image.naturalWidth) / (2 * item.image.naturalHeight) : 0;
  const alpha =
    (MIN_PARTICLE_ALPHA + depth * (1 - MIN_PARTICLE_ALPHA)) *
    cfg.baseOpacity *
    dustShimmer *
    edgeOpacity(cfg, p.x, p.y, radius);
  if (!alpha) return;
  ctx.globalAlpha = alpha;

  const rot = resolveParticleRotation(cfg, p, item);
  if (item.image) {
    drawImageParticle(ctx, item.image, p.x, p.y, d, rot, seconds);
    return;
  }

  if (item.shape === "sand" || !sp) {
    const rG = Math.max(0.75, d * 0.34);
    ctx.globalAlpha = alpha * 0.78;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rG * 1.25, rG * 0.85, rot, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  const sRat = d / bucketD;
  const flipY =
    FLAT3D_SHAPES.has(item.shape) && cfg.spin > 0 ? 0.25 + 0.75 * Math.abs(Math.cos(p.flip)) : 1;
  const rainStretch =
    item.shape === "rain" ? 1 + Math.min(MAX_RAIN_STRETCH, Math.hypot(p.vx, p.vy) / 240) : 1;
  drawSpriteParticle(ctx, sp, p, sRat, rot, flipY * rainStretch, base);
}

function drawAtmosphereWind(
  rc: RenderContext,
  w: AtmosphereLayer,
  cfg: AtmoConfig,
  palette: readonly string[],
  field: Current[],
  sim?: AtmoSim,
): void {
  if (fogOn(w)) drawFog(rc, cfg, w, w.hazeColor ?? DEFAULT_FOG_COLOR, field);
  const drift = particleDrift(w);
  if (sim?.powder && drift && (cfg.wind.gusts || cfg.wind.swirl))
    drawPowder(rc, palette, sim.powder, (drift * cfg.baseOpacity) / 100);
}

function resolveSpriteTable(
  rc: RenderContext,
  cfg: AtmoConfig,
  pool: readonly PoolItem[],
  palette: readonly string[],
  bucketD: number,
): (Sprite | null)[] {
  const table: (Sprite | null)[] = new Array(pool.length * palette.length);
  for (let pi = 0; pi < pool.length; pi++) {
    const item = pool[pi];
    for (let ci = 0; ci < palette.length; ci++) {
      const color = palette[ci] ?? "#ffffff";
      table[pi * palette.length + ci] =
        item && !item.image && item.shape !== "sand"
          ? flakeSprite(rc.cache, bucketD, color, cfg.glow, item.shape)
          : null;
    }
  }

  return table;
}

const configs = new WeakMap<AtmosphereLayer, AtmoConfig>();
function configFor(layer: AtmosphereLayer, width: number, height: number) {
  const cached = configs.get(layer);
  if (cached && cached.width === width && cached.height === height) return cached;
  const config = buildAtmoConfig(layer, width, height);
  configs.set(layer, config);
  return config;
}

export function drawAtmosphere(
  rc: RenderContext,
  w: AtmosphereLayer,
  visibleAtmospheres = 1,
): void {
  const { ctx, width, height, seconds } = rc;
  const cfg = configFor(w, width, height);
  const palette = paletteOf(w, "#ffffff");
  const field = windField(cfg.wind, seconds);
  const sim =
    w.particlesEnabled === false
      ? undefined
      : advanceAtmoSim(rc, cfg, w, Math.max(SIM_CACHE_LIMIT, visibleAtmospheres), field);

  ctx.save();
  drawAtmosphereWind(rc, w, cfg, palette, field, sim);
  if (sim) drawParticles(rc, w, cfg, sim, palette);
  ctx.restore();
}

function spriteClip(cfg: AtmoConfig, scale: number) {
  const { left, top, width, height } = cfg.wind;
  const pad = 2 / scale;
  return (p: AtmoParticle, sprite: Sprite, shape: string) => {
    // The sprite includes its glow. Summed half-extents cover every rotation
    // and the sprite only shrinks, except for rain at high speed.
    const { x, y, w, h } = sprite;
    const stretch = shape === "rain" ? 1 + MAX_RAIN_STRETCH : 1;
    const reach = pad + Math.max(-x, x + w) + stretch * Math.max(-y, y + h);
    return (
      p.x + reach < left ||
      p.x - reach > left + width ||
      p.y + reach < top ||
      p.y - reach > top + height
    );
  };
}

function particlePool(w: AtmosphereLayer, images: RenderContext["images"]) {
  const rawAssets = Array.isArray(w.assets) ? w.assets : [];
  const shapes = Array.isArray(w.flakeShapes) ? w.flakeShapes : rawAssets.length ? [] : ["dot"];
  return buildItemPool(shapes, rawAssets, w.poolOrder, images, "dot");
}

function drawParticles(
  rc: RenderContext,
  w: AtmosphereLayer,
  cfg: AtmoConfig,
  sim: AtmoSim,
  palette: readonly string[],
) {
  const { ctx } = rc;
  const colorMode = w.colorMode || "random";
  const shapeMode = w.shapeMode || "random";
  const pool = particlePool(w, rc.images);

  // Cache one full-size sprite per (shape, color, glow) once per frame instead of per particle.
  const bucketD = Math.max(8, Math.ceil(cfg.size / 4) * 4);
  const sprites = resolveSpriteTable(rc, cfg, pool, palette, bucketD);
  const m = ctx.getTransform();
  const base: BaseTransform = {
    a: m.a,
    d: m.d,
    e: m.e,
    f: m.f,
    simple: m.b === 0 && m.c === 0,
  };

  const scale = w.clipPath?.length ? clipScale(ctx, m) : undefined;
  const outside = scale ? spriteClip(cfg, scale) : undefined;
  const cState = { prev: -1 };
  const pState = { prev: -1 };
  const palLen = palette.length;
  for (let i = 0; i < cfg.count; i++) {
    const p = sim.particles[i];
    if (!p) continue;
    const ci = pickIndex(i, palLen, cfg.seed + 41, colorMode, cState);
    const pi = pickIndex(i, pool.length, cfg.seed + 83, shapeMode, pState);
    const color = palette[ci] ?? "#ffffff";
    const item = pool[pi] ?? { shape: "dot", image: null };
    const sp = sprites[pi * palLen + ci] ?? null;
    // Advance both choices even for culled particles.
    if (sp && outside?.(p, sp, item.shape)) continue;
    drawSingleParticle(rc, cfg, p, item, color, sp, bucketD, base);
  }
}
