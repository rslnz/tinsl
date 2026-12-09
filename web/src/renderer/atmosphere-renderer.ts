import type { AtmosphereWidget } from "@tinsl/shared";
import { flakeSprite } from "./flake-sprites.js";
import {
  type AtmoParticle,
  type AtmoSim,
  buildItemPool,
  drawAsset,
  hash,
  hexToRgb,
  noise,
  num,
  type PoolItem,
  paletteOf,
  pickIndex,
  type RenderContext,
} from "./math.js";

interface Eddy {
  x: number;
  y: number;
  rad: number;
  dir: number;
  pulse: number;
}

interface AtmoConfig {
  width: number;
  height: number;
  minDim: number;
  seed: number;
  count: number;
  size: number;
  speed: number;
  baseWind: number;
  windDir: number;
  jitter: number;
  sway: number;
  spin: number;
  gusts: number;
  swirl: number;
  glow: number;
  baseOpacity: number;
  margin: number;
  spanX: number;
  spanY: number;
}

function wrapRange(value: number, span: number, offset: number): number {
  return (((value % span) + span) % span) - offset;
}

function makeEddies(cfg: AtmoConfig, t: number): Eddy[] {
  const list: Eddy[] = [];
  if (cfg.swirl <= 0.01) return list;

  for (let e = 0; e < 4; e++) {
    const ex0 = noise(e * 7 + 1, cfg.seed + 501) * (cfg.width + 180);
    const ey0 = noise(e * 7 + 2, cfg.seed + 501) * cfg.height;
    const dir = e % 2 === 0 ? 1 : -1;
    const driftVx = cfg.baseWind * 0.42 + (36 + e * 18) * cfg.windDir;
    const ex = wrapRange(ex0 + t * driftVx, cfg.width + 220, 110);
    const ey = ey0 + Math.sin(t * (0.45 + e * 0.21) + e * 1.9) * cfg.height * 0.24;
    const rad = cfg.minDim * (0.19 + (e % 3) * 0.075);
    const pulse = 0.65 + 0.35 * Math.sin(t * (0.9 + e * 0.31) + e * 2.7);
    list.push({ x: ex, y: ey, rad, dir, pulse });
  }
  return list;
}

function sampleWindField(
  cfg: AtmoConfig,
  x: number,
  y: number,
  t: number,
  eddies: readonly Eddy[],
): { gx: number; gy: number; gustEnergy: number; eddyEnergy: number } {
  let gx = cfg.baseWind;
  let gy = cfg.speed;
  let gustEnergy = 0;
  let eddyEnergy = 0;

  if (cfg.gusts > 0.01) {
    const band = y / Math.max(140, cfg.height * 0.45);
    const w1 = Math.sin(band * 1.9 - t * 1.35);
    const w2 = Math.sin(t * 0.78 + 1.4);
    const burst = Math.max(0, 0.55 + 0.45 * (w1 * 0.6 + w2 * 0.4));
    const surge = burst * burst * cfg.gusts;
    gustEnergy = surge;
    gx += Math.abs(cfg.baseWind) > 10 ? cfg.baseWind * surge * 1.15 : cfg.windDir * 150 * surge;
    const maxLift = Math.max(24, Math.abs(cfg.speed) * 0.58);
    const liftWave =
      0.5 + 0.5 * Math.sin((x * cfg.windDir) / Math.max(160, cfg.width * 0.35) - t * 1.6);
    const lift = surge * Math.min(maxLift, 28 + Math.abs(cfg.baseWind) * 0.16 + cfg.swirl * 24);
    gy -= lift * liftWave;
  }

  if (cfg.swirl > 0.01) {
    const invL = 1 / (cfg.minDim * 0.28);
    const sx = x * invL;
    const sy = y * invL;
    const flowMag = Math.hypot(cfg.baseWind, cfg.speed);
    const amp = cfg.swirl * Math.min(260, Math.max(32, flowMag * 0.68));
    const dPsi1Dy = Math.sin(sx + t * 1.15) * Math.cos(sy - t * 0.9);
    const dPsi1Dx = Math.cos(sx + t * 1.15) * Math.sin(sy - t * 0.9);
    const dPsi2Dy = -0.65 * Math.cos(sx * 1.65 - t * 1.55) * Math.sin(sy * 1.65 + t * 1.15);
    const dPsi2Dx = -0.65 * Math.sin(sx * 1.65 - t * 1.55) * Math.cos(sy * 1.65 + t * 1.15);
    gx += (dPsi1Dy + dPsi2Dy) * amp;
    gy -= (dPsi1Dx + dPsi2Dx) * amp;

    for (const ed of eddies) {
      const dx = x - ed.x;
      const dy = y - ed.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= ed.rad * ed.rad || d2 <= 16) continue;
      const d = Math.sqrt(d2);
      const u = 1 - d / ed.rad;
      const ring = u * Math.min(1, d / (ed.rad * 0.22));
      const str = ring * cfg.swirl * ed.pulse * Math.min(420, Math.max(55, flowMag * 1.35));
      gx += (-dy / d) * ed.dir * str;
      gy += (dx / d) * ed.dir * str;
      eddyEnergy = Math.max(eddyEnergy, ring * cfg.swirl);
    }
  }

  return { gx, gy, gustEnergy, eddyEnergy };
}

function makeParticle(cfg: AtmoConfig, i: number): AtmoParticle {
  const nDepth = noise(i * 7, cfg.seed);
  const depth = 1 - cfg.jitter * 0.72 + cfg.jitter * 0.72 * nDepth;
  return {
    x: noise(i * 7 + 1, cfg.seed) * cfg.spanX - cfg.margin,
    y: noise(i * 7 + 2, cfg.seed) * cfg.spanY - cfg.margin,
    vx: cfg.baseWind * depth,
    vy: cfg.speed * depth,
    nDepth,
    rot: noise(i * 7 + 3, cfg.seed + 29) * 6.28,
    rotSign: noise(i * 7 + 4, cfg.seed + 19) - 0.5,
    flip: noise(i * 7 + 5, cfg.seed + 37) * 6.28,
    phase: noise(i * 7 + 6, cfg.seed + 53) * 6.28,
  };
}

function stepSim(cfg: AtmoConfig, sim: AtmoSim, dt: number, t: number): void {
  const eddies = makeEddies(cfg, t);
  const pts = sim.particles;

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (!p) continue;
    const depth = 1 - cfg.jitter * 0.72 + cfg.jitter * 0.72 * p.nDepth;
    const f = sampleWindField(cfg, p.x, p.y, t, eddies);
    const swayAmp = (18 + depth * 42) * cfg.sway * (0.45 + cfg.jitter * 0.85);
    const swayVx = cfg.sway > 0.01 ? Math.sin(t * (1.2 + depth * 1.3) + p.phase) * swayAmp : 0;
    const targetVx = (f.gx + swayVx) * depth;
    const targetVy = f.gy * depth;
    const responsiveness = 2.4 + (1 - depth) * 2.8 + cfg.gusts * 1.4;
    const kDrag = 1 - Math.exp(-dt * responsiveness);

    p.vx += (targetVx - p.vx) * kDrag;
    p.vy += (targetVy - p.vy) * kDrag;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    if (p.x < -cfg.margin || p.x > cfg.width + cfg.margin) {
      p.x = ((((p.x + cfg.margin) % cfg.spanX) + cfg.spanX) % cfg.spanX) - cfg.margin;
      p.y = noise(i * 13 + Math.floor(t * 7), cfg.seed + 911) * cfg.spanY - cfg.margin;
    }
    if (p.y < -cfg.margin || p.y > cfg.height + cfg.margin) {
      p.y = ((((p.y + cfg.margin) % cfg.spanY) + cfg.spanY) % cfg.spanY) - cfg.margin;
      p.x = noise(i * 13 + Math.floor(t * 7) + 3, cfg.seed + 919) * cfg.spanX - cfg.margin;
    }

    const turbBoost = 1 + f.gustEnergy * 1.6 + f.eddyEnergy * 2.8;
    p.rot += p.rotSign * 4.2 * cfg.spin * turbBoost * dt;
    p.flip += (1.9 + depth * 2.2) * cfg.spin * turbBoost * dt;
  }
}

function drawWindPuffs(
  ctx: CanvasRenderingContext2D,
  cfg: AtmoConfig,
  wr: number,
  wg: number,
  wb: number,
  seconds: number,
  windPower: number,
): void {
  const puffCount = Math.max(
    7,
    Math.min(18, Math.round(8 + Math.abs(cfg.baseWind) / 55 + cfg.swirl * 4)),
  );
  const puffSpd = Math.max(55, Math.abs(cfg.baseWind) * 0.72 + cfg.gusts * 75);
  const meanTilt = Math.atan2(cfg.speed * 0.35, Math.abs(cfg.baseWind) + 120) * cfg.windDir;
  const lowBias = cfg.speed <= 0;

  for (let k = 0; k < puffCount; k++) {
    const rx = cfg.minDim * (0.28 + noise(k * 7 + 1, cfg.seed + 851) * 0.34);
    const ry = rx * (0.26 + noise(k * 7 + 2, cfg.seed + 851) * 0.22);
    const spanW = cfg.width + rx * 2.4;
    const speedScale = 0.65 + noise(k * 7 + 4, cfg.seed + 851) * 0.6;
    const startX = noise(k * 7 + 3, cfg.seed + 851) * spanW;
    const px = wrapRange(startX + seconds * puffSpd * cfg.windDir * speedScale, spanW, rx * 1.2);
    const yRand = noise(k * 7 + 5, cfg.seed + 851);
    const pyBase = lowBias ? cfg.height * (0.22 + yRand ** 0.65 * 0.85) : yRand * cfg.height;
    const bobFreq = 0.6 + noise(k * 7 + 6, cfg.seed + 851) * 0.6;
    const py = pyBase + Math.sin(seconds * bobFreq + k * 1.9) * (16 + cfg.swirl * 24);
    const pulse = 0.55 + 0.45 * Math.sin(seconds * (0.7 + k * 0.23) + k * 2.7);
    const pAlpha = (0.035 + 0.085 * pulse * windPower) * windPower * cfg.baseOpacity;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(meanTilt);
    ctx.scale(1, ry / rx);
    const cg = ctx.createRadialGradient(0, 0, rx * 0.05, 0, 0, rx);
    cg.addColorStop(0, `rgba(${wr},${wg},${wb},${pAlpha.toFixed(3)})`);
    cg.addColorStop(0.48, `rgba(${wr},${wg},${wb},${(pAlpha * 0.45).toFixed(3)})`);
    cg.addColorStop(1, `rgba(${wr},${wg},${wb},0)`);
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// Wind & particle simulation tuning constants
const STREAM_STEP_SEC = 0.05; // Integration step for each wind streamline segment
const STREAM_MAX_SPEED = 480; // Caps streamline length in storms without amplifying calm jitter
const DEPTH_JITTER_SPAN = 0.72; // Max parallax depth spread when jitter = 100%
const WARMUP_FRAMES = 24; // Pre-warmed 30fps steps so particles enter swirling on frame 0
const MAX_PARTICLES = 5000;
const SIM_CACHE_LIMIT = 8;

function traceWindStreak(
  cfg: AtmoConfig,
  eddies: readonly Eddy[],
  startX: number,
  startY: number,
  seconds: number,
): { ptsLine: Array<[number, number]>; avgMag: number } {
  let sx = startX;
  let sy = startY;
  const ptsLine: Array<[number, number]> = [[sx, sy]];
  let avgMag = 0;

  for (let st = 0; st < 6; st++) {
    const f = sampleWindField(cfg, sx, sy, seconds, eddies);
    const vLen = Math.hypot(f.gx, f.gy);
    avgMag += vLen;
    if (vLen < 1) break;
    const scaleV = vLen > STREAM_MAX_SPEED ? STREAM_MAX_SPEED / vLen : 1;
    sx += f.gx * scaleV * STREAM_STEP_SEC;
    sy += f.gy * scaleV * STREAM_STEP_SEC;
    ptsLine.push([sx, sy]);
  }
  return { ptsLine, avgMag };
}

function drawWindStreaks(
  ctx: CanvasRenderingContext2D,
  cfg: AtmoConfig,
  eddies: readonly Eddy[],
  wr: number,
  wg: number,
  wb: number,
  seconds: number,
): void {
  const streakCount = Math.max(4, Math.min(12, Math.round(4 + Math.abs(cfg.baseWind) / 70)));
  ctx.lineCap = "round";
  const spd = Math.max(90, Math.abs(cfg.baseWind) * 1.45 + cfg.gusts * 110);

  for (let k = 0; k < streakCount; k++) {
    const spanW = cfg.width + 220;
    const speedScale = 0.7 + noise(k * 5 + 2, cfg.seed + 801) * 0.55;
    const startX = noise(k * 5 + 1, cfg.seed + 801) * spanW;
    const sx = wrapRange(startX + seconds * spd * cfg.windDir * speedScale, spanW, 110);
    const sy =
      noise(k * 5 + 3, cfg.seed + 801) * cfg.height + Math.sin(seconds * 0.9 + k * 1.7) * 24;
    const { ptsLine, avgMag } = traceWindStreak(cfg, eddies, sx, sy, seconds);
    const flowVis = Math.min(1, avgMag / (6 * 75));
    const first = ptsLine[0];
    const last = ptsLine[ptsLine.length - 1];
    if (ptsLine.length < 3 || flowVis < 0.08 || !first || !last) continue;

    const pulse = 0.5 + 0.5 * Math.sin(seconds * (1.3 + k * 0.41) + k * 2.3);
    const windStrength = Math.max(
      cfg.gusts,
      cfg.swirl * 0.8,
      Math.min(1, Math.abs(cfg.baseWind) / 280),
    );
    const alpha = (0.04 + 0.1 * pulse * windStrength) * flowVis * cfg.baseOpacity;
    const g = ctx.createLinearGradient(first[0], first[1], last[0], last[1]);
    g.addColorStop(0, `rgba(${wr},${wg},${wb},0)`);
    g.addColorStop(0.5, `rgba(${wr},${wg},${wb},${alpha.toFixed(3)})`);
    g.addColorStop(1, `rgba(${wr},${wg},${wb},0)`);

    ctx.strokeStyle = g;
    ctx.lineWidth = 0.85 + noise(k * 5 + 4, cfg.seed + 801) * 0.9;
    ctx.beginPath();
    ctx.moveTo(first[0], first[1]);
    for (let st = 1; st < ptsLine.length - 1; st++) {
      const a = ptsLine[st];
      const b = ptsLine[st + 1];
      if (a && b) ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5);
    }
    ctx.lineTo(last[0], last[1]);
    ctx.stroke();
  }
}

function drawWindHazeAndStreaks(
  ctx: CanvasRenderingContext2D,
  cfg: AtmoConfig,
  palette: readonly string[],
  seconds: number,
  windPower: number,
): void {
  const eddies = makeEddies(cfg, seconds);
  const wRgb = hexToRgb(palette[0], [235, 246, 255]);
  const wRgb2 = hexToRgb(palette[Math.min(1, palette.length - 1)], wRgb);
  const wr = Math.round(wRgb[0] * 0.65 + wRgb2[0] * 0.35);
  const wg = Math.round(wRgb[1] * 0.65 + wRgb2[1] * 0.35);
  const wb = Math.round(wRgb[2] * 0.65 + wRgb2[2] * 0.35);

  drawWindPuffs(ctx, cfg, wr, wg, wb, seconds, windPower);
  drawWindStreaks(ctx, cfg, eddies, wr, wg, wb, seconds);
}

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

function drawSingleParticle(
  rc: RenderContext,
  cfg: AtmoConfig,
  p: AtmoParticle,
  item: PoolItem,
  color: string,
): void {
  const { ctx, cache, seconds } = rc;
  const depth = 1 - cfg.jitter * DEPTH_JITTER_SPAN + cfg.jitter * DEPTH_JITTER_SPAN * p.nDepth;
  const d = Math.max(2, cfg.size * depth);
  const dustShimmer =
    !item.image && item.shape === "dust"
      ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(seconds * (0.9 + depth * 0.9) + p.phase))
      : 1;
  // Deeper (farther) particles stay at least 32% opaque so distant snow remains readable on OBS
  const alpha = (0.32 + depth * 0.68) * cfg.baseOpacity * dustShimmer;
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
  const scaleY =
    flipY * (item.shape === "rain" ? 1 + Math.min(1.6, Math.hypot(p.vx, p.vy) / 240) : 1);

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

function createWarmedSim(cfg: AtmoConfig, seconds: number): AtmoSim {
  const sim: AtmoSim = { particles: [], lastT: seconds };
  for (let i = 0; i < cfg.count; i++) sim.particles.push(makeParticle(cfg, i));
  const warmDt = 1 / 30;
  for (let k = WARMUP_FRAMES; k >= 1; k--) stepSim(cfg, sim, warmDt, seconds - k * warmDt);
  return sim;
}

function advanceAtmoSim(rc: RenderContext, cfg: AtmoConfig, wId: string): AtmoSim {
  const { cache, seconds } = rc;
  const simKey = `${wId}:${cfg.seed}:${cfg.width}x${cfg.height}`;
  let sim = cache.atmo.get(simKey);

  if (!sim) {
    sim = createWarmedSim(cfg, seconds);
    if (cache.atmo.size >= SIM_CACHE_LIMIT) {
      const firstKey = cache.atmo.keys().next().value;
      if (firstKey !== undefined) cache.atmo.delete(firstKey);
    }
    cache.atmo.set(simKey, sim);
    return sim;
  }

  while (sim.particles.length < cfg.count)
    sim.particles.push(makeParticle(cfg, sim.particles.length));
  if (sim.particles.length > cfg.count) sim.particles.length = cfg.count;
  const rawDt = seconds - sim.lastT;
  // Clamp dt to 50ms so background-tab stalls never teleport particles in one jump
  const dt = rawDt < 0 || rawDt > 1.5 ? 1 / 30 : Math.min(0.05, rawDt);
  if (dt > 0.0001) stepSim(cfg, sim, dt, seconds);
  sim.lastT = seconds;
  return sim;
}

function buildAtmoConfig(w: AtmosphereWidget, width: number, height: number): AtmoConfig {
  const seed = hash(`${w.id || ""}:${w.seed || 0}`);
  // Normalize particle density against a 1000x1000 reference area so small previews match 1080p
  const areaFactor = Math.max(0.08, (width * height) / 1_000_000);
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

export function drawAtmosphere(rc: RenderContext, w: AtmosphereWidget): void {
  const { ctx, width, height, seconds, images } = rc;
  const cfg = buildAtmoConfig(w, width, height);
  const palette = paletteOf(w, "#ffffff");
  const colorMode = w.colorMode || "random";
  const shapeMode = w.shapeMode || "random";
  const rawAssets = Array.isArray(w.assets) ? w.assets : [];
  const shapes = Array.isArray(w.flakeShapes) ? w.flakeShapes : rawAssets.length ? [] : ["dot"];
  const pool = buildItemPool(shapes, rawAssets, w.poolOrder, images, "dot");
  const sim = advanceAtmoSim(rc, cfg, w.id || "snow");

  ctx.save();
  const windPower = Math.max(Math.min(1, Math.abs(cfg.baseWind) / 90), cfg.gusts);
  if (w.windLines && windPower > 0.08) {
    drawWindHazeAndStreaks(ctx, cfg, palette, seconds, windPower);
  }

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
