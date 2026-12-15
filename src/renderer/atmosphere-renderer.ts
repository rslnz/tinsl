import type { AtmosphereWidget } from "../shared/index.js";
import {
  type AtmoConfig,
  drawWindHazeAndStreaks,
  makeEddies,
  sampleWindField,
  wrapRange,
} from "./atmosphere-wind.js";
import { flakeSprite } from "./flake-sprites.js";
import {
  type AtmoParticle,
  type AtmoSim,
  buildItemPool,
  drawAsset,
  hash,
  noise,
  num,
  type PoolItem,
  paletteOf,
  pickIndex,
  type RenderContext,
} from "./math.js";

// Particle simulation & rendering constants
const REFERENCE_AREA_PX = 1_000_000; // 1 MP reference area so density scales evenly across sizes
const MIN_AREA_FACTOR = 0.08;
const MAX_PARTICLES = 5000;
const SIM_CACHE_LIMIT = 8;
const WARMUP_FRAMES = 24;
const MAX_STEP_DT = 0.05;
const DEPTH_JITTER_SPAN = 0.72;
const MIN_PARTICLE_ALPHA = 0.32;
const STATIC_SHAPES = new Set(["dot", "bubble", "ember", "dust"]);
const FLAT3D_SHAPES = new Set(["confetti", "petal", "leaf"]);

function depthOf(jitter: number, nDepth: number): number {
  return 1 - jitter * DEPTH_JITTER_SPAN + jitter * DEPTH_JITTER_SPAN * nDepth;
}

function makeParticle(cfg: AtmoConfig, i: number): AtmoParticle {
  const nDepth = noise(i * 7, cfg.seed);
  const depth = depthOf(cfg.jitter, nDepth);
  return {
    x: noise(i * 7 + 1, cfg.seed) * cfg.spanX - cfg.margin,
    y: noise(i * 7 + 2, cfg.seed) * cfg.spanY - cfg.margin,
    vx: cfg.baseWind * depth,
    vy: cfg.speed * depth,
    nDepth,
    rot: noise(i * 7 + 3, cfg.seed + 29) * Math.PI * 2,
    rotSign: noise(i * 7 + 4, cfg.seed + 19) - 0.5,
    flip: noise(i * 7 + 5, cfg.seed + 37) * Math.PI * 2,
    phase: noise(i * 7 + 6, cfg.seed + 53) * Math.PI * 2,
  };
}

function stepSim(
  cfg: AtmoConfig,
  sim: AtmoSim,
  dt: number,
  t: number,
  eddies: readonly ReturnType<typeof makeEddies>[number][] = makeEddies(cfg, t),
): void {
  const wrapSeed = Math.floor(t * 7);

  for (let i = 0; i < sim.particles.length; i++) {
    const p = sim.particles[i];
    if (!p) continue;

    const depth = depthOf(cfg.jitter, p.nDepth);
    const field = sampleWindField(cfg, p.x, p.y, t, eddies);
    const swayAmp = (18 + depth * 42) * cfg.sway * (0.45 + cfg.jitter * 0.85);
    const swayVx = cfg.sway > 0.01 ? Math.sin(t * (1.2 + depth * 1.3) + p.phase) * swayAmp : 0;

    // Smaller (farther) particles react faster to gusts; closer ones carry momentum
    const responsiveness = 2.4 + (1 - depth) * 2.8 + cfg.gusts * 1.4;
    const kDrag = 1 - Math.exp(-dt * responsiveness);
    p.vx += ((field.gx + swayVx) * depth - p.vx) * kDrag;
    p.vy += (field.gy * depth - p.vy) * kDrag;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Re-randomize the orthogonal coordinate on wrap so density stays uniform
    if (p.x < -cfg.margin || p.x > cfg.width + cfg.margin) {
      p.x = wrapRange(p.x + cfg.margin, cfg.spanX, cfg.margin);
      p.y = noise(i * 13 + wrapSeed, cfg.seed + 911) * cfg.spanY - cfg.margin;
    }

    if (p.y < -cfg.margin || p.y > cfg.height + cfg.margin) {
      p.y = wrapRange(p.y + cfg.margin, cfg.spanY, cfg.margin);
      p.x = noise(i * 13 + wrapSeed + 3, cfg.seed + 919) * cfg.spanX - cfg.margin;
    }

    const turbBoost = 1 + field.gustEnergy * 1.6 + field.eddyEnergy * 2.8;
    p.rot += p.rotSign * 4.2 * cfg.spin * turbBoost * dt;
    p.flip += (1.9 + depth * 2.2) * cfg.spin * turbBoost * dt;
  }
}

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

function drawSingleParticle(
  rc: RenderContext,
  cfg: AtmoConfig,
  p: AtmoParticle,
  item: PoolItem,
  color: string,
): void {
  const { ctx, cache, seconds } = rc;
  const depth = depthOf(cfg.jitter, p.nDepth);
  const d = Math.max(2, cfg.size * depth);
  const isDust = !item.image && item.shape === "dust";
  const dustShimmer = isDust
    ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(seconds * (0.9 + depth * 0.9) + p.phase))
    : 1;
  const alpha =
    (MIN_PARTICLE_ALPHA + depth * (1 - MIN_PARTICLE_ALPHA)) * cfg.baseOpacity * dustShimmer;
  ctx.globalAlpha = alpha;

  const rot = resolveParticleRotation(cfg, p, item);
  if (item.image) {
    drawImageParticle(ctx, item.image, p.x, p.y, d, rot, seconds);
    return;
  }

  if (item.shape === "sand") {
    const rG = Math.max(0.75, d * 0.34);
    ctx.globalAlpha = alpha * 0.78;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rG * 1.25, rG * 0.85, rot, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  const bucketD = Math.max(2, Math.round(d));
  const sp = flakeSprite(cache, bucketD, color, cfg.glow, item.shape);
  const sRat = d / bucketD;
  const flipY =
    FLAT3D_SHAPES.has(item.shape) && cfg.spin > 0 ? 0.25 + 0.75 * Math.abs(Math.cos(p.flip)) : 1;
  const rainStretch = item.shape === "rain" ? 1 + Math.min(1.6, Math.hypot(p.vx, p.vy) / 240) : 1;
  const scaleY = flipY * rainStretch;

  if (rot || Math.abs(scaleY - 1) > 0.01) {
    ctx.save();
    ctx.translate(p.x, p.y);
    if (rot) ctx.rotate(rot);
    if (Math.abs(scaleY - 1) > 0.01) ctx.scale(1, scaleY);
    ctx.drawImage(sp.canvas, sp.x * sRat, sp.y * sRat, sp.w * sRat, sp.h * sRat);
    ctx.restore();
    return;
  }

  ctx.drawImage(sp.canvas, p.x + sp.x * sRat, p.y + sp.y * sRat, sp.w * sRat, sp.h * sRat);
}

function advanceAtmoSim(
  rc: RenderContext,
  cfg: AtmoConfig,
  wId: string,
  cacheLimit: number,
  eddies: readonly ReturnType<typeof makeEddies>[number][],
): AtmoSim {
  const { cache, seconds } = rc;
  const simKey = `${wId}:${cfg.seed}:${cfg.width}x${cfg.height}`;
  let sim = cache.atmo.get(simKey);

  if (!sim) {
    sim = { particles: [], lastT: seconds };
    for (let i = 0; i < cfg.count; i++) sim.particles.push(makeParticle(cfg, i));
    const warmDt = 1 / 30;
    for (let k = WARMUP_FRAMES; k >= 1; k--) stepSim(cfg, sim, warmDt, seconds - k * warmDt);
    if (cache.atmo.size >= cacheLimit) {
      const firstKey = cache.atmo.keys().next().value;
      if (firstKey !== undefined) cache.atmo.delete(firstKey);
    }

    cache.atmo.set(simKey, sim);
    return sim;
  }

  cache.atmo.delete(simKey);
  cache.atmo.set(simKey, sim);

  while (sim.particles.length < cfg.count)
    sim.particles.push(makeParticle(cfg, sim.particles.length));
  if (sim.particles.length > cfg.count) sim.particles.length = cfg.count;
  const rawDt = seconds - sim.lastT;
  const dt = rawDt < 0 || rawDt > 1.5 ? 1 / 30 : Math.min(MAX_STEP_DT, rawDt);
  if (dt > 0.0001) stepSim(cfg, sim, dt, seconds, eddies);
  sim.lastT = seconds;
  return sim;
}

function buildAtmoConfig(w: AtmosphereWidget, width: number, height: number): AtmoConfig {
  const seed = hash(`${w.id || ""}:${w.seed || 0}`);
  // Scale count proportionally to a 1 MP reference area so visual density is size-independent
  const areaFactor = Math.max(MIN_AREA_FACTOR, (width * height) / REFERENCE_AREA_PX);
  const size = num(w.size, 7, 1, 200);
  const margin = Math.max(24, size * 1.8);
  const baseWind = num(w.wind, 0, -1200, 1200);

  return {
    width,
    height,
    minDim: Math.max(120, Math.min(width, height)),
    seed,
    count: Math.min(MAX_PARTICLES, Math.round(num(w.density, 120, 0, 4000) * areaFactor)),
    size,
    speed: num(w.speed, 55, -800, 1200),
    baseWind,
    windDir: baseWind >= 0 ? 1 : -1,
    jitter: num(w.jitter, 50, 0, 100) / 100,
    sway: num(w.sway, 50, 0, 100) / 100,
    spin: num(w.spin, 35, 0, 100) / 100,
    gusts: num(w.gusts, 0, 0, 100) / 100,
    swirl: num(w.swirl, 0, 0, 100) / 100,
    glow: num(w.glow, 20, 0, 100),
    baseOpacity: num(w.opacity, 100, 10, 100) / 100,
    margin,
    spanX: width + margin * 2,
    spanY: height + margin * 2,
  };
}

function drawAtmosphereWind(
  rc: RenderContext,
  w: AtmosphereWidget,
  cfg: AtmoConfig,
  palette: readonly string[],
  eddies: readonly ReturnType<typeof makeEddies>[number][],
): void {
  const fallback = w.windLines ? 60 : 0;
  const haze = num(w.haze, fallback, 0, 100) / 100;
  const streaks = num(w.windStreaks, fallback, 0, 100) / 100;
  if (haze > 0.01 || streaks > 0.01) {
    drawWindHazeAndStreaks(rc.ctx, cfg, palette, rc.seconds, haze, streaks, eddies, w.hazeColor);
  }
}

export function drawAtmosphere(
  rc: RenderContext,
  w: AtmosphereWidget,
  visibleAtmospheres = 1,
): void {
  const { ctx, width, height, seconds, images } = rc;
  const cfg = buildAtmoConfig(w, width, height);
  const palette = paletteOf(w, "#ffffff");
  const colorMode = w.colorMode || "random";
  const shapeMode = w.shapeMode || "random";
  const rawAssets = Array.isArray(w.assets) ? w.assets : [];
  const shapes = Array.isArray(w.flakeShapes) ? w.flakeShapes : rawAssets.length ? [] : ["dot"];
  const pool = buildItemPool(shapes, rawAssets, w.poolOrder, images, "dot");
  const eddies = makeEddies(cfg, seconds);
  const sim = advanceAtmoSim(
    rc,
    cfg,
    w.id || "snow",
    Math.max(SIM_CACHE_LIMIT, visibleAtmospheres),
    eddies,
  );

  ctx.save();
  drawAtmosphereWind(rc, w, cfg, palette, eddies);

  const cState = { prev: -1 };
  const pState = { prev: -1 };
  for (let i = 0; i < cfg.count; i++) {
    const p = sim.particles[i];
    if (!p) continue;
    const color =
      palette[pickIndex(i, palette.length, cfg.seed + 41, colorMode, cState)] ?? "#ffffff";
    const item = pool[pickIndex(i, pool.length, cfg.seed + 83, shapeMode, pState)] ?? {
      shape: "dot",
      image: null,
    };
    drawSingleParticle(rc, cfg, p, item, color);
  }

  ctx.restore();
}
