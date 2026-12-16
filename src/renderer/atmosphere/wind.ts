import { hexToRgb, lruGet, lruSet, noise, type RenderCache, type Sprite } from "../math.js";

export interface Eddy {
  x: number;
  y: number;
  rad: number;
  dir: number;
  pulse: number;
}

export interface AtmoConfig {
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

export interface WindSample {
  gx: number;
  gy: number;
  gustEnergy: number;
  eddyEnergy: number;
}

// Vortex eddy geometry & motion constants
const EDDY_COUNT = 4;
const EDDY_OVERSCAN_PX = 110;
const EDDY_WIND_DRIFT_RATIO = 0.42;
const EDDY_BASE_DRIFT_PX_S = 36;
const EDDY_INDEX_DRIFT_STEP = 18;
const EDDY_Y_SWAY_RATIO = 0.24;
const EDDY_BASE_RADIUS_RATIO = 0.19;
const EDDY_RADIUS_STEP_RATIO = 0.075;
const EDDY_CORE_DEADZONE_RATIO = 0.22;
const EDDY_MIN_SPEED = 55;
const EDDY_MAX_SPEED = 420;
const EDDY_FLOW_SPEED_SCALE = 1.35;

// Gust wave & lift constants
const GUST_FALLBACK_PUSH = 150;
const GUST_WIND_PUSH_SCALE = 1.15;
const GUST_MAX_LIFT_RATIO = 0.58;
const GUST_MIN_LIFT = 24;

// 2D streamfunction curl-noise constants (divergence-free turbulence)
const CURL_SCALE_RATIO = 0.28;
const CURL_MIN_AMP = 32;
const CURL_MAX_AMP = 260;
const CURL_FLOW_AMP_SCALE = 0.68;
const CURL_OCTAVE2_WEIGHT = -0.65;
const CURL_OCTAVE2_FREQ = 1.65;

// Wind haze & streamline visual constants
const PUFF_MIN_COUNT = 7;
const PUFF_MAX_COUNT = 18;
const PUFF_MIN_SPEED = 55;
const STREAK_MIN_COUNT = 4;
const STREAK_MAX_COUNT = 12;
const STREAK_STEPS = 6;
const STREAK_STEP_SEC = 0.05;
const STREAK_MAX_SPEED = 480;
const STREAK_MIN_SPEED = 90;
const STREAK_VIS_REF_SPEED = 75;
const STREAK_MIN_VISIBILITY = 0.08;

export function wrapRange(value: number, span: number, offset: number): number {
  return (((value % span) + span) % span) - offset;
}

export function makeEddies(cfg: AtmoConfig, t: number): Eddy[] {
  if (cfg.swirl <= 0.01) return [];

  const eddies: Eddy[] = [];
  const spanW = cfg.width + EDDY_OVERSCAN_PX * 2;

  for (let e = 0; e < EDDY_COUNT; e++) {
    const startX = noise(e * 7 + 1, cfg.seed + 501) * (cfg.width + 180);
    const startY = noise(e * 7 + 2, cfg.seed + 501) * cfg.height;
    const dir = e % 2 === 0 ? 1 : -1;
    const driftVx =
      cfg.baseWind * EDDY_WIND_DRIFT_RATIO +
      (EDDY_BASE_DRIFT_PX_S + e * EDDY_INDEX_DRIFT_STEP) * cfg.windDir;

    const x = wrapRange(startX + t * driftVx, spanW, EDDY_OVERSCAN_PX);
    const y = startY + Math.sin(t * (0.45 + e * 0.21) + e * 1.9) * cfg.height * EDDY_Y_SWAY_RATIO;
    const rad = cfg.minDim * (EDDY_BASE_RADIUS_RATIO + (e % 3) * EDDY_RADIUS_STEP_RATIO);
    const pulse = 0.65 + 0.35 * Math.sin(t * (0.9 + e * 0.31) + e * 2.7);
    eddies.push({ x, y, rad, dir, pulse });
  }

  return eddies;
}

function addGustVelocity(cfg: AtmoConfig, x: number, y: number, t: number, out: WindSample): void {
  // Horizontal gust varies only with Y and vertical lift varies only with X,
  // keeping d(gx)/dx + d(gy)/dy = 0 so particles never clump into bands.
  const band = y / Math.max(140, cfg.height * 0.45);
  const w1 = Math.sin(band * 1.9 - t * 1.35);
  const w2 = Math.sin(t * 0.78 + 1.4);
  const burst = Math.max(0, 0.55 + 0.45 * (w1 * 0.6 + w2 * 0.4));
  const surge = burst * burst * cfg.gusts;

  const push =
    Math.abs(cfg.baseWind) > 10
      ? cfg.baseWind * surge * GUST_WIND_PUSH_SCALE
      : cfg.windDir * GUST_FALLBACK_PUSH * surge;

  const maxLift = Math.max(GUST_MIN_LIFT, Math.abs(cfg.speed) * GUST_MAX_LIFT_RATIO);
  const liftPhase = (x * cfg.windDir) / Math.max(160, cfg.width * 0.35) - t * 1.6;
  const liftWave = 0.5 + 0.5 * Math.sin(liftPhase);
  const liftAmp = Math.min(maxLift, 28 + Math.abs(cfg.baseWind) * 0.16 + cfg.swirl * 24);

  out.gx += push;
  out.gy -= surge * liftAmp * liftWave;
  out.gustEnergy = surge;
}

function addCurlVelocity(
  cfg: AtmoConfig,
  x: number,
  y: number,
  t: number,
  flowMag: number,
  out: WindSample,
): void {
  const invScale = 1 / (cfg.minDim * CURL_SCALE_RATIO);
  const sx = x * invScale;
  const sy = y * invScale;
  const amp =
    cfg.swirl * Math.min(CURL_MAX_AMP, Math.max(CURL_MIN_AMP, flowMag * CURL_FLOW_AMP_SCALE));

  // Octave 1 streamfunction derivatives: vx = +dPsi/dy, vy = -dPsi/dx
  const ax1 = sx + t * 1.15;
  const ay1 = sy - t * 0.9;
  const dPsi1Dy = Math.sin(ax1) * Math.cos(ay1);
  const dPsi1Dx = Math.cos(ax1) * Math.sin(ay1);

  // Octave 2 streamfunction derivatives
  const ax2 = sx * CURL_OCTAVE2_FREQ - t * 1.55;
  const ay2 = sy * CURL_OCTAVE2_FREQ + t * 1.15;
  const dPsi2Dy = CURL_OCTAVE2_WEIGHT * Math.cos(ax2) * Math.sin(ay2);
  const dPsi2Dx = CURL_OCTAVE2_WEIGHT * Math.sin(ax2) * Math.cos(ay2);

  out.gx += (dPsi1Dy + dPsi2Dy) * amp;
  out.gy -= (dPsi1Dx + dPsi2Dx) * amp;
}

function addEddiesVelocity(
  cfg: AtmoConfig,
  x: number,
  y: number,
  eddies: readonly Eddy[],
  flowMag: number,
  out: WindSample,
): void {
  let energy = 0;
  const speedCap = Math.min(
    EDDY_MAX_SPEED,
    Math.max(EDDY_MIN_SPEED, flowMag * EDDY_FLOW_SPEED_SCALE),
  );

  for (const ed of eddies) {
    const dx = x - ed.x;
    const dy = y - ed.y;
    const d2 = dx * dx + dy * dy;
    if (d2 >= ed.rad * ed.rad || d2 <= 16) continue;

    const d = Math.sqrt(d2);
    const falloff = 1 - d / ed.rad;
    const coreRamp = Math.min(1, d / (ed.rad * EDDY_CORE_DEADZONE_RATIO));
    const ring = falloff * coreRamp;
    const str = ring * cfg.swirl * ed.pulse * speedCap;

    out.gx += (-dy / d) * ed.dir * str;
    out.gy += (dx / d) * ed.dir * str;
    energy = Math.max(energy, ring * cfg.swirl);
  }

  out.eddyEnergy = energy;
}

const SHARED_WIND: WindSample = { gx: 0, gy: 0, gustEnergy: 0, eddyEnergy: 0 };

export function sampleWindField(
  cfg: AtmoConfig,
  x: number,
  y: number,
  t: number,
  eddies: readonly Eddy[],
  out: WindSample = SHARED_WIND,
): WindSample {
  out.gx = cfg.baseWind;
  out.gy = cfg.speed;
  out.gustEnergy = 0;
  out.eddyEnergy = 0;

  if (cfg.gusts > 0.01) addGustVelocity(cfg, x, y, t, out);

  if (cfg.swirl > 0.01) {
    const flowMag = Math.hypot(cfg.baseWind, cfg.speed);
    addCurlVelocity(cfg, x, y, t, flowMag, out);
    addEddiesVelocity(cfg, x, y, eddies, flowMag, out);
  }

  return out;
}

function puffSprite(cache: RenderCache | undefined, rgbStr: string): HTMLCanvasElement {
  const key = `puff|${rgbStr}`;
  const cached = cache && lruGet(cache.flakes, key);
  if (cached) return cached.canvas;

  const dim = 64;
  const r = dim / 2;
  const canvas = document.createElement("canvas");
  canvas.width = dim;
  canvas.height = dim;
  const c = canvas.getContext("2d");
  if (c) {
    const cg = c.createRadialGradient(r, r, r * 0.05, r, r, r);
    cg.addColorStop(0, `rgba(${rgbStr},1)`);
    cg.addColorStop(0.48, `rgba(${rgbStr},0.45)`);
    cg.addColorStop(1, `rgba(${rgbStr},0)`);
    c.fillStyle = cg;
    c.fillRect(0, 0, dim, dim);
  }

  if (cache) {
    const entry: Sprite = { canvas, x: -r, y: -r, w: dim, h: dim };
    lruSet(cache.flakes, key, entry, 512);
  }

  return canvas;
}

function drawWindPuffs(
  ctx: CanvasRenderingContext2D,
  cfg: AtmoConfig,
  rgbStr: string,
  seconds: number,
  intensity: number,
  cache?: RenderCache,
): void {
  const puffCount = Math.max(
    PUFF_MIN_COUNT,
    Math.min(PUFF_MAX_COUNT, Math.round(8 + Math.abs(cfg.baseWind) / 55 + cfg.swirl * 4)),
  );
  const puffSpd = Math.max(PUFF_MIN_SPEED * 0.45, Math.abs(cfg.baseWind) * 0.72 + cfg.gusts * 75);
  const meanTilt = Math.atan2(cfg.speed * 0.35, Math.abs(cfg.baseWind) + 120) * cfg.windDir;
  const lowBias = cfg.speed <= 0;
  const puff = puffSprite(cache, rgbStr);

  for (let k = 0; k < puffCount; k++) {
    const rx = cfg.minDim * (0.28 + noise(k * 7 + 1, cfg.seed + 851) * 0.34);
    const ry = rx * (0.26 + noise(k * 7 + 2, cfg.seed + 851) * 0.22);
    const spanW = cfg.width + rx * 2.4;
    const startX = noise(k * 7 + 3, cfg.seed + 851) * spanW;
    const speedScale = 0.65 + noise(k * 7 + 4, cfg.seed + 851) * 0.6;
    const px = wrapRange(startX + seconds * puffSpd * cfg.windDir * speedScale, spanW, rx * 1.2);

    const yRand = noise(k * 7 + 5, cfg.seed + 851);
    const pyBase = lowBias ? cfg.height * (0.22 + yRand ** 0.65 * 0.85) : yRand * cfg.height;
    const bobFreq = 0.6 + noise(k * 7 + 6, cfg.seed + 851) * 0.6;
    const py = pyBase + Math.sin(seconds * bobFreq + k * 1.9) * (16 + cfg.swirl * 24);
    const pulse = 0.55 + 0.45 * Math.sin(seconds * (0.7 + k * 0.23) + k * 2.7);
    const alpha = (0.04 + 0.1 * pulse) * intensity * cfg.baseOpacity;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(px, py);
    if (meanTilt) ctx.rotate(meanTilt);
    ctx.drawImage(puff, -rx, -ry, rx * 2, ry * 2);
    ctx.restore();
  }
}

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

  for (let st = 0; st < STREAK_STEPS; st++) {
    const f = sampleWindField(cfg, sx, sy, seconds, eddies);
    const vLen = Math.hypot(f.gx, f.gy);
    avgMag += vLen;
    if (vLen < 1) break;
    const scaleV = vLen > STREAK_MAX_SPEED ? STREAK_MAX_SPEED / vLen : 1;
    sx += f.gx * scaleV * STREAK_STEP_SEC;
    sy += f.gy * scaleV * STREAK_STEP_SEC;
    ptsLine.push([sx, sy]);
  }

  return { ptsLine, avgMag };
}

function drawWindStreaks(
  ctx: CanvasRenderingContext2D,
  cfg: AtmoConfig,
  eddies: readonly Eddy[],
  rgbStr: string,
  seconds: number,
  intensity: number,
): void {
  const streakCount = Math.max(
    STREAK_MIN_COUNT,
    Math.min(STREAK_MAX_COUNT, Math.round(4 + Math.abs(cfg.baseWind) / 70)),
  );
  const spd = Math.max(STREAK_MIN_SPEED, Math.abs(cfg.baseWind) * 1.45 + cfg.gusts * 110);
  const spanW = cfg.width + EDDY_OVERSCAN_PX * 2;
  ctx.lineCap = "round";

  for (let k = 0; k < streakCount; k++) {
    const startX = noise(k * 5 + 1, cfg.seed + 801) * spanW;
    const speedScale = 0.7 + noise(k * 5 + 2, cfg.seed + 801) * 0.55;
    const sx = wrapRange(
      startX + seconds * spd * cfg.windDir * speedScale,
      spanW,
      EDDY_OVERSCAN_PX,
    );
    const sy =
      noise(k * 5 + 3, cfg.seed + 801) * cfg.height + Math.sin(seconds * 0.9 + k * 1.7) * 24;

    const { ptsLine, avgMag } = traceWindStreak(cfg, eddies, sx, sy, seconds);
    const flowVis = Math.min(1, avgMag / (STREAK_STEPS * STREAK_VIS_REF_SPEED));
    const first = ptsLine[0];
    const last = ptsLine[ptsLine.length - 1];
    if (ptsLine.length < 3 || flowVis < STREAK_MIN_VISIBILITY || !first || !last) continue;

    const pulse = 0.5 + 0.5 * Math.sin(seconds * (1.3 + k * 0.41) + k * 2.3);
    const windStrength = Math.max(
      cfg.gusts,
      cfg.swirl * 0.8,
      Math.min(1, Math.abs(cfg.baseWind) / 280),
    );
    const alpha = (0.05 + 0.12 * pulse * windStrength) * flowVis * intensity * cfg.baseOpacity;

    const g = ctx.createLinearGradient(first[0], first[1], last[0], last[1]);
    g.addColorStop(0, `rgba(${rgbStr},0)`);
    g.addColorStop(0.5, `rgba(${rgbStr},${alpha.toFixed(3)})`);
    g.addColorStop(1, `rgba(${rgbStr},0)`);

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

export function drawWindHazeAndStreaks(
  ctx: CanvasRenderingContext2D,
  cfg: AtmoConfig,
  palette: readonly string[],
  seconds: number,
  haze: number,
  streaks: number,
  eddies: readonly Eddy[] = makeEddies(cfg, seconds),
  hazeColor?: string,
  cache?: RenderCache,
): void {
  const rgb = hazeColor
    ? hexToRgb(hazeColor, [235, 246, 255])
    : (() => {
        const c1 = hexToRgb(palette[0], [235, 246, 255]);
        const c2 = hexToRgb(palette[Math.min(1, palette.length - 1)], c1);
        return [
          Math.round(c1[0] * 0.65 + c2[0] * 0.35),
          Math.round(c1[1] * 0.65 + c2[1] * 0.35),
          Math.round(c1[2] * 0.65 + c2[2] * 0.35),
        ] as const;
      })();
  const rgbStr = `${rgb[0]},${rgb[1]},${rgb[2]}`;

  if (haze > 0.01) drawWindPuffs(ctx, cfg, rgbStr, seconds, haze, cache);
  if (streaks > 0.01) drawWindStreaks(ctx, cfg, eddies, rgbStr, seconds, streaks);
}
