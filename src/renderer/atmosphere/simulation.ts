import type { AtmosphereLayer } from "../../shared/index.js";
import { hash, noise, num, smoothstep } from "../math.js";
import {
  type AtmoParticle,
  type AtmoSim,
  lruGet,
  lruSet,
  type RenderContext,
} from "../render-cache.js";
import { advancePowder, response } from "./powder.js";
import {
  background,
  type Current,
  midpointVelocity,
  minRollRadius,
  velocity,
  type Wind,
  windField,
  windOf,
} from "./wind.js";

export interface AtmoConfig {
  width: number;
  height: number;
  seed: number;
  count: number;
  size: number;
  speed: number;
  wind: Wind;
  jitter: number;
  sway: number;
  spin: number;
  glow: number;
  baseOpacity: number;
  margin: number;
  spanX: number;
  spanY: number;
}

const REFERENCE_AREA_PX = 1_000_000; // 1 MP reference area so density scales evenly across sizes
const MIN_AREA_FACTOR = 0.08;
const MAX_PARTICLES = 5000;
const WARMUP_FRAMES = 24;
const MAX_STEP_DT = 1 / 30;
const DEPTH_JITTER_SPAN = 0.72;

// Keep even the fastest crossings inside the hidden half of the margin.
function wrapRange(value: number, span: number, margin: number) {
  if (value < 0) return span - margin + Math.max(value, -margin / 2);
  return -margin + Math.min(value - span, margin / 2);
}

export function edgeOpacity(cfg: AtmoConfig, x: number, y: number, radius = 0): number {
  const pad = cfg.margin / 2;
  if (radius > pad) {
    // A panoramic image may still cover a large strip after its center exits.
    // Start fading it earlier, without dimming the middle of a narrow overlay.
    const fadeX = Math.min(radius, pad + cfg.width / 4);
    const fadeY = cfg.spin ? Math.min(radius, pad + cfg.height / 4) : pad;
    const u = (pad + Math.min(x, cfg.width - x)) / fadeX;
    const v = (pad + Math.min(y, cfg.height - y)) / fadeY;
    return smoothstep(0, 1, Math.min(u, v));
  }

  const outside = Math.max(-x, x - cfg.width, -y, y - cfg.height);
  return outside <= 0 ? 1 : 1 - smoothstep(0, pad, outside);
}

// A faint response in the distance keeps the layers moving together
// without letting a single foreground gust clear the whole view.
function gustExposure(depth: number): number {
  const far = 0.025 + 0.975 * smoothstep(0.23, 0.65, depth);
  const near = 0.1 + 0.9 * ((1 - depth) / 0.29);
  return Math.min(1, far, near);
}

export function depthOf(jitter: number, nDepth: number): number {
  return 1 - jitter * DEPTH_JITTER_SPAN + jitter * DEPTH_JITTER_SPAN * nDepth;
}

function initialDepth(i: number, seed: number): number {
  if (i >= 2) return noise(i * 7, seed);

  // A pair in the middle two quarters always has one flake sensitive to gusts.
  // Vary the order so a repeating shape or color isn't tied to the foreground.
  const phase = (noise(0, seed) + i * 0.5) % 1;
  return 0.25 + phase * 0.5;
}

function makeParticle(cfg: AtmoConfig, i: number, speed: number): AtmoParticle {
  const nDepth = initialDepth(i, cfg.seed);
  const depth = depthOf(cfg.jitter, nDepth);

  return {
    x: noise(i * 7 + 1, cfg.seed) * cfg.spanX - cfg.margin,
    y: noise(i * 7 + 2, cfg.seed) * cfg.spanY - cfg.margin,
    lift: 0,
    calmX: speed,
    calmY: cfg.speed * depth,
    vx: speed,
    vy: cfg.speed * depth,
    nDepth,
    rot: noise(i * 7 + 3, cfg.seed + 29) * Math.PI * 2,
    rotSign: noise(i * 7 + 4, cfg.seed + 19) - 0.5,
    flip: noise(i * 7 + 5, cfg.seed + 37) * Math.PI * 2,
    phase: noise(i * 7 + 6, cfg.seed + 53) * Math.PI * 2,
  };
}

function resetLift(p: AtmoParticle) {
  p.calmX = p.vx;
  p.calmY = p.vy;
  p.lift = 0;
}

interface Air {
  base: number;
  currents: readonly Current[];
  radius: number;
  time: number;
}

function airAt(air: Air, p: AtmoParticle, x: number, y: number, dt = 0) {
  // Sample nearby slices of the same gust. A flake keeps its depth and
  // lateral phase through a wrap, so the flow stays continuous in time.
  const u = x + (p.phase / (2 * Math.PI) - 0.5) * air.radius * 0.66;
  const v = y + (p.nDepth - 0.5) * air.radius;
  return dt
    ? midpointVelocity(air.base, air.currents, u, v, dt)
    : velocity(air.base, air.currents, u, v);
}

function reenter(p: AtmoParticle, cfg: AtmoConfig, air: Air, fall: number, i: number) {
  const { base, time } = air;
  // Changing density should not reroute the flakes that remain.
  const entry = i + MAX_PARTICLES * Math.round(time * 60);
  const y = noise(entry, cfg.seed + 630) * cfg.height;
  const exposure = gustExposure(p.nDepth);
  const left = -cfg.margin;
  const right = cfg.width + cfg.margin;
  const vx = (x: number) => base + exposure * (airAt(air, p, x, y).vx - base);
  const fromLeft = vx(left);
  const fromRight = -vx(right);

  // A weak or opposing wind can strand a whole stream of flakes offscreen.
  // Return them where the current enters, or let gravity bring them in.
  if (Math.max(fromLeft, fromRight) > Math.abs(fall)) {
    p.x = fromLeft > fromRight ? left : right;
    p.vx = fromLeft > fromRight ? fromLeft : -fromRight;
    p.y = y;
  } else if (Math.abs(fall) > 1) {
    p.x = noise(entry, cfg.seed + 911) * cfg.width;
    p.y = fall > 0 ? -cfg.margin : cfg.height + cfg.margin;
    p.vx = base;
  } else {
    // With no fall, a particle parked above or below the scene may never return.
    p.x = p.x < 0 ? right : left;
    p.y = y;
    p.vx = base;
  }
}

function recycle(p: AtmoParticle, cfg: AtmoConfig, air: Air, fall: number, i: number) {
  if (p.x < -cfg.margin || p.x > cfg.width + cfg.margin) {
    const blownAside = Math.abs(p.vx - air.base) > Math.abs(air.base);
    if (blownAside && (air.currents.length || Math.abs(fall) > 1)) {
      reenter(p, cfg, air, fall, i);
    } else {
      p.x = wrapRange(p.x + cfg.margin, cfg.spanX, cfg.margin);
      p.vx = air.base;
    }

    p.vy = fall;
    resetLift(p);
  } else if ((p.y < -cfg.margin && p.vy <= 0) || (p.y > cfg.height + cfg.margin && p.vy >= 0)) {
    p.y = wrapRange(p.y + cfg.margin, cfg.spanY, cfg.margin);
    p.x = noise(i * 13 + Math.floor(air.time * 7) + 3, cfg.seed + 919) * cfg.spanX - cfg.margin;
    resetLift(p);
  }
}

function stepSim(
  cfg: AtmoConfig,
  sim: AtmoSim,
  dt: number,
  t: number,
  currents: readonly Current[] = windField(cfg.wind, t),
): void {
  const base = background(cfg.wind, t).speed;
  const air = { base, currents, radius: minRollRadius(cfg.wind), time: t };
  const calm = { vx: base, vy: 0, energy: 0 };

  for (let i = 0; i < sim.particles.length; i++) {
    const p = sim.particles[i];
    if (!p) continue;

    const depth = depthOf(cfg.jitter, p.nDepth);
    const exposure = gustExposure(p.nDepth);
    const field = currents.length ? airAt(air, p, p.x, p.y, dt) : calm;
    const swayAmp = (18 + depth * 42) * cfg.sway * (0.45 + cfg.jitter * 0.85);
    const swayVx = cfg.sway > 0.01 ? Math.sin(t * (1.2 + depth * 1.3) + p.phase) * swayAmp : 0;

    // Smaller (farther) particles react faster to gusts; closer ones carry momentum
    const inertia = 0.066 + 0.084 * p.nDepth;
    const kDrag = 1 - Math.exp(-dt / inertia);
    const sway = swayVx * depth;
    const fall = cfg.speed * depth;
    p.calmX += (base + sway - p.calmX) * kDrag;
    p.calmY += (fall - p.calmY) * kDrag;
    p.vx += (base + sway + (field.vx - base) * exposure - p.vx) * kDrag;
    p.vy += (fall + field.vy * exposure - p.vy) * kDrag;
    if (p.lift || p.vx !== p.calmX || p.vy !== p.calmY) {
      p.lift = response(p.lift, Math.hypot(p.vx - p.calmX, p.vy - p.calmY), dt);
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    recycle(p, cfg, air, fall, i);

    const turbBoost = 1 + field.energy * exposure * 2.8;
    p.rot += p.rotSign * 4.2 * cfg.spin * turbBoost * dt;
    p.flip += (1.9 + depth * 2.2) * cfg.spin * turbBoost * dt;
  }
}

function syncParticleCount(sim: AtmoSim, cfg: AtmoConfig, time: number) {
  if (sim.particles.length === cfg.count) return;
  const speed = background(cfg.wind, time).speed;
  while (sim.particles.length < cfg.count)
    sim.particles.push(makeParticle(cfg, sim.particles.length, speed));
  if (sim.particles.length > cfg.count) sim.particles.length = cfg.count;
}

function resizeParticles(sim: AtmoSim, cfg: AtmoConfig): boolean {
  const { width, height } = sim;
  if (!width || !height) return false;
  if (width === cfg.width && height === cfg.height) return true;
  const sx = cfg.width / width,
    sy = cfg.height / height;
  if (Math.max(sx, sy, 1 / sx, 1 / sy, sx / sy, sy / sx) >= 2) return false;

  // Leave sub-pixel crop adjustments alone, but accumulate them against
  // the last resampled size so a slow resize cannot expose an empty strip.
  if (Math.abs(cfg.width - width) < 3 && Math.abs(cfg.height - height) < 3) return true;
  const { margin, spanX, spanY } = cfg;
  for (const p of sim.particles) {
    p.x = ((p.x + margin) * spanX) / (width + 2 * margin) - margin;
    p.y = ((p.y + margin) * spanY) / (height + 2 * margin) - margin;
  }

  for (const p of sim.powder?.drops ?? []) {
    p.x *= sx;
    p.y *= sy;
  }

  sim.width = cfg.width;
  sim.height = cfg.height;
  return true;
}

export function advanceAtmoSim(
  rc: Pick<RenderContext, "cache" | "seconds">,
  cfg: AtmoConfig,
  layer: AtmosphereLayer,
  cacheLimit: number,
  currents: readonly Current[],
): AtmoSim {
  const { cache, seconds } = rc;
  const simKey = `${layer.id}:${cfg.seed}`;
  let sim = lruGet(cache.atmo, simKey);
  if (!sim || !resizeParticles(sim, cfg)) {
    sim = { particles: [], lastT: seconds, width: cfg.width, height: cfg.height };
    const warmDt = 1 / 30;
    syncParticleCount(sim, cfg, seconds - WARMUP_FRAMES * warmDt);
    for (let k = WARMUP_FRAMES; k >= 1; k--) stepSim(cfg, sim, warmDt, seconds - k * warmDt);
    lruSet(cache.atmo, simKey, sim, cacheLimit);
    advancePowder(cfg, layer, sim, currents, seconds, 1 / 60);
    return sim;
  }

  syncParticleCount(sim, cfg, seconds);
  const rawDt = seconds - sim.lastT;
  const resumed = rawDt < 0 || rawDt > 1.5;
  if (resumed) sim.powder = undefined;
  const elapsed = resumed ? MAX_STEP_DT : rawDt;
  // Split slow frames without dropping time or sampling every step at the final gust position.
  if (elapsed === 0) return sim;
  const steps = Math.max(1, Math.ceil(elapsed / MAX_STEP_DT - 1e-9));
  const dt = elapsed / steps;
  for (let i = 1; i <= steps; i++) {
    const t = seconds - (steps - i) * dt;
    const field = i === steps ? currents : windField(cfg.wind, t);
    stepSim(cfg, sim, dt, t, field);
    advancePowder(cfg, layer, sim, field, t, dt);
  }

  sim.lastT = seconds;
  return sim;
}

export function buildAtmoConfig(w: AtmosphereLayer, width: number, height: number): AtmoConfig {
  const seed = hash(`${w.id || ""}:${w.seed || 0}`);
  const areaFactor = Math.max(MIN_AREA_FACTOR, (width * height) / REFERENCE_AREA_PX);
  const size = num(w.size, 7, 1, 200);
  const margin = Math.max(24, size * 1.8);
  return {
    width,
    height,
    wind: windOf(w, width, height, seed),
    seed,
    count: Math.min(MAX_PARTICLES, Math.round(num(w.density, 120, 0, 4000) * areaFactor)),
    size,
    speed: num(w.speed, 55, -800, 1200),
    jitter: num(w.jitter, 50, 0, 100) / 100,
    sway: num(w.sway, 50, 0, 100) / 100,
    spin: num(w.spin, 35, 0, 100) / 100,
    glow: num(w.glow, 20, 0, 100),
    baseOpacity: num(w.opacity, 100, 10, 100) / 100,
    margin,
    spanX: width + margin * 2,
    spanY: height + margin * 2,
  };
}
