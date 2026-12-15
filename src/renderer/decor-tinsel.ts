import { buildWire, distribute, type EffectParams, type Point2D } from "../shared/index.js";
import { type EffectPlan, pointsKey } from "./effect-cache.js";
import { lightIndex } from "./light-index.js";
import {
  hexToRgb,
  mixRgb,
  noise,
  num,
  paletteOf,
  pickIndex,
  type RenderContext,
  type Rgb,
  type SceneLight,
  type SmoothCurve,
  sampleCurve,
  shapeCurve,
  strokeCurve,
  type TinselReflection,
} from "./math.js";

// Tinsel foil strand & reflection tuning constants
const TINSEL_RADIUS_RATIO = 0.52;
const TINSEL_MULTI_STRAND_SCALE = 0.72;
const TINSEL_TWIST_FREQ = 0.28;
const TINSEL_UNDER_STEP_SCALE = 1.1;
const TINSEL_FOIL_STEP_SCALE = 0.72;
const TINSEL_SPECULAR_SHIMMER_EXP = 4;
const TINSEL_LIGHT_RESPONSE_EXP = 2.6; // Steep drop-off so foil dims quickly when bulbs dim
const TINSEL_MIN_REFLECTION_WEIGHT = 0.06;

function buildTinselCurves(
  baseCurve: readonly Point2D[],
  wStyle: string,
  radius: number,
  seed: number,
): Point2D[][] {
  if (wStyle !== "double" && wStyle !== "braid") return [[...baseCurve]];
  const sampled = sampleCurve(baseCurve, 4);
  if (sampled.length < 2) return [[...baseCurve]];

  if (wStyle === "double") {
    const sep = Math.max(5, radius * (0.48 + noise(73, seed) * 0.16));
    const ph = noise(67, seed) * Math.PI * 2;
    return ([-1, 1] as const).map((sgn) =>
      sampled.map(([x, y, nx, ny, d]) => {
        const wob = Math.sin(d * 0.04 + ph + (sgn > 0 ? 1.2 : 0)) * 1.4;
        const off = sgn * sep + wob;
        return [x + nx * off, y + ny * off] as Point2D;
      }),
    );
  }

  const amp = Math.max(5, radius * (0.45 + noise(83, seed) * 0.15));
  const ph0 = noise(71, seed) * Math.PI * 2;
  const pitch = 0.1 + noise(79, seed) * 0.07;
  return [ph0, ph0 + Math.PI].map((ph) =>
    sampled.map(([x, y, nx, ny, d]) => {
      const off = Math.sin(d * pitch + ph) * amp;
      return [x + nx * off, y + ny * off] as Point2D;
    }),
  );
}

interface TinselRunStyle {
  subRadius: number;
  palette: readonly string[];
  paletteRgb: readonly Rgb[];
  baseRgb: Rgb;
  coreDark: string;
  shadeCol: string;
  colorMode: string;
  jitter: number;
  sparkle: number;
  strandW: number;
  step: number;
}

function drawTinselGlintStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sr: number,
  alpha: number,
  color: string,
  lineWidth: number,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(x - sr, y);
  ctx.lineTo(x + sr, y);
  ctx.moveTo(x, y - sr);
  ctx.lineTo(x, y + sr);
  ctx.stroke();
  ctx.restore();
}

function prepareUnderlayer(
  plan: EffectPlan,
  curve: readonly Point2D[],
  runSeed: number,
  st: TinselRunStyle,
): void {
  // Small consecutive strips avoid caching the transparent center of a frame.
  let points: Point2D[] = [];

  function flush() {
    const strip = points;
    points = [];
    plan.base(strip, 4, (ctx) => {
      ctx.strokeStyle = st.shadeCol;
      ctx.lineWidth = st.strandW * 1.15;

      for (let i = 0; i < strip.length; i += 3) {
        const a = strip[i],
          b = strip[i + 1],
          c = strip[i + 2];
        if (!a || !b || !c) continue;

        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.quadraticCurveTo(b[0], b[1], c[0], c[1]);
        ctx.stroke();
      }
    });
  }

  distribute(curve, st.step * TINSEL_UNDER_STEP_SCALE, 0, (x, y, dx, dy, i) => {
    const twist = Math.sin(i * TINSEL_TWIST_FREQ + runSeed * 0.01);
    const side = i % 2 ? 1 : -1;
    const n1 = noise(i * 3, runSeed);
    const n2 = noise(i * 3 + 1, runSeed);
    const env = 0.72 + 0.28 * Math.abs(twist);
    const len = st.subRadius * env * (0.65 + n1 * (0.28 + st.jitter * 0.22)) * side;
    const tilt = (0.32 + (n2 - 0.5) * (0.25 + st.jitter * 0.35)) * st.subRadius * 0.45;

    points.push(
      [x - dx * tilt * 0.35, y - dy * tilt * 0.35],
      [x + dy * len * 0.55 + dx * tilt * 0.4, y - dx * len * 0.55 + dy * tilt * 0.4],
      [x + dy * len + dx * tilt, y - dx * len + dy * tilt],
    );

    if (points.length === 3 * 48) flush();
  });

  if (points.length) flush();
}

interface Foil extends TinselReflection {
  phase: number;
  width: number;
  lightSide: number;
  dark: string;
}

function buildFoil(
  curve: readonly Point2D[],
  cRun: number,
  runSeed: number,
  st: TinselRunStyle,
): Foil[] {
  const colorState = { prev: -1 };
  const foil: Foil[] = [];

  distribute(curve, st.step * TINSEL_FOIL_STEP_SCALE, st.step * 0.35, (x, y, dx, dy, i) => {
    const twist = Math.sin(i * TINSEL_TWIST_FREQ + 0.8);
    const side = i % 2 ? 1 : -1;
    const n1 = noise(i * 5 + 1, runSeed);
    const n2 = noise(i * 5 + 2, runSeed);
    const n3 = noise(i * 5 + 3, runSeed);
    const env = 0.68 + 0.32 * Math.abs(twist);
    const len = st.subRadius * env * (0.58 + n1 * (0.34 + st.jitter * 0.26)) * side;
    const forward = (0.22 + twist * 0.16 + (n2 - 0.5) * (0.24 + st.jitter * 0.38)) * Math.abs(len);
    const bend = (n3 - 0.5) * (0.22 + st.jitter * 0.28) * Math.abs(len);
    const cIdx = pickIndex(i + cRun, st.palette.length, runSeed + 31, st.colorMode, colorState);
    const rgb: Rgb = st.paletteRgb[cIdx] ?? st.baseRgb;

    const lightSide = side < 0 ? 0.14 : -0.1;
    const endX = x + dy * len + dx * forward;
    const endY = y - dx * len + dy * forward;
    const midX = x + dy * len * 0.52 + dx * (forward * 0.35 + bend);
    const midY = y - dx * len * 0.52 + dy * (forward * 0.35 + bend);

    const sr = Math.min(
      3.2,
      Math.max(1.3, (1.2 + st.subRadius * 0.09) * (0.5 + st.sparkle * 0.45)),
    );
    foil.push({
      x,
      y,
      midX,
      midY,
      endX,
      endY,
      w: st.strandW * (0.85 + n1 * 0.35),
      baseRgb: rgb,
      sparkle: st.sparkle,
      shimmerWave: 0,
      phase: i * 0.48 + n2 * 6.28,
      width: st.strandW * (0.8 + n1 * 0.35),
      lightSide,
      dark: mixRgb(rgb, [14, 18, 24], -lightSide),
      n3,
      sr,
    });
  });

  return foil;
}

function drawFoil({ ctx, seconds, tinselReflections }: RenderContext, foil: Foil[]): void {
  for (const strand of foil) {
    const { n3, phase, sparkle } = strand;
    const wave = 0.5 + 0.5 * Math.sin(seconds * (2 + n3 * 2.5) + phase);
    const glint = wave ** TINSEL_SPECULAR_SHIMMER_EXP * sparkle * 0.72;
    const boost = Math.min(0.85, strand.lightSide + glint);

    ctx.strokeStyle = boost > 0.02 ? mixRgb(strand.baseRgb, [255, 253, 244], boost) : strand.dark;
    ctx.lineWidth = strand.width;
    ctx.beginPath();
    ctx.moveTo(strand.x, strand.y);
    ctx.quadraticCurveTo(strand.midX, strand.midY, strand.endX, strand.endY);
    ctx.stroke();

    if (sparkle <= 0) continue;

    strand.shimmerWave = wave;
    tinselReflections.push(strand);

    if (wave > 0.96 && n3 > 1 - sparkle * 0.22) {
      const alpha = Math.min(0.72, (wave - 0.96) * 20 * (0.35 + sparkle * 0.65));
      drawTinselGlintStar(ctx, strand.endX, strand.endY, strand.sr, alpha, "#ffffff", 0.8);
    }
  }
}

export function drawTinsel(
  rc: RenderContext,
  layer: EffectParams,
  pts: SmoothCurve,
  seed: number,
): void {
  const key = `tinsel|${seed}|${pointsKey(pts)}|${Number(!!pts._smooth)}|${layer.size ?? ""}|${layer.fullness ?? ""}|${layer.jitter ?? ""}|${layer.sparkle ?? ""}|${layer.colorMode ?? ""}|${paletteOf(layer, "#8cc9a3").join(",")}|${layer.wireStyle ?? ""}|${layer.wireShape ?? ""}|${layer.interval ?? ""}|${layer.sag ?? ""}|${layer.spansCount ?? ""}`;

  rc.cache.effects.draw(rc, key, (plan) => prepareTinsel(plan, layer, pts, seed));
}

function prepareTinsel(plan: EffectPlan, layer: EffectParams, pts: SmoothCurve, seed: number) {
  const size = num(layer.size, 22, 6, 80);
  const radius = size * TINSEL_RADIUS_RATIO;
  const palette = paletteOf(layer, "#8cc9a3");
  const fullness = num(layer.fullness, 100, 50, 150) / 100;

  const rawCurve = buildWire(
    pts,
    num(layer.interval, 260, 10, 6000),
    num(layer.sag, 0, 0, 100),
    layer.spansCount,
    !!pts._smooth,
  );
  const wShape = layer.wireShape || (layer.wireStyle === "wave" ? "wave" : "straight");
  const baseCurve = shapeCurve(rawCurve, wShape, seed, Math.max(0.85, radius / 12));
  const curves = buildTinselCurves(baseCurve, layer.wireStyle || "single", radius, seed);

  const paletteRgb: Rgb[] = palette.map((hex) => hexToRgb(hex, [120, 185, 145]));
  const baseRgb: Rgb = paletteRgb[0] ?? [120, 185, 145];
  const st: TinselRunStyle = {
    subRadius: curves.length > 1 ? radius * TINSEL_MULTI_STRAND_SCALE : radius,
    palette,
    paletteRgb,
    baseRgb,
    coreDark: mixRgb(baseRgb, [8, 10, 14], 0.72),
    shadeCol: mixRgb(baseRgb, [10, 14, 20], 0.45),
    colorMode: layer.colorMode || "seq",
    jitter: num(layer.jitter, 25, 0, 100) / 100,
    sparkle: num(layer.sparkle, 35, 0, 100) / 100,
    strandW: Math.min(1.85, Math.max(0.95, 0.9 + size * 0.02)),
    step: Math.max(1.3, (2.2 + size * 0.045) / fullness),
  };

  curves.forEach((curve, cRun) => {
    const runSeed = seed + cRun * 97;
    const foil = buildFoil(curve, cRun, runSeed, st);

    plan.frame(({ ctx }) => strokeCurve(ctx, curve, st.coreDark, Math.max(2, st.subRadius * 0.42)));
    prepareUnderlayer(plan, curve, runSeed, st);
    plan.frame((rc) => drawFoil(rc, foil));
  });
}

function findStrongestLight(
  s: TinselReflection,
  sceneLights: readonly SceneLight[],
): { light: SceneLight; weight: number } | null {
  let bestL: SceneLight | null = null;
  let bestW = 0;

  for (const L of sceneLights) {
    const dx = s.endX - L.x;
    const dy = s.endY - L.y;
    if (Math.abs(dx) > L.rad || Math.abs(dy) > L.rad) continue;
    const d2 = dx * dx + dy * dy;
    if (d2 >= L.rad * L.rad) continue;
    const f = 1 - Math.sqrt(d2) / L.rad;
    const wgt = f * f * Math.max(0, L.a) ** TINSEL_LIGHT_RESPONSE_EXP;
    if (wgt > bestW) {
      bestW = wgt;
      bestL = L;
    }
  }

  return bestL && bestW >= TINSEL_MIN_REFLECTION_WEIGHT ? { light: bestL, weight: bestW } : null;
}

export function drawTinselReflections(rc: RenderContext): void {
  const { ctx, sceneLights, tinselReflections } = rc;
  if (!sceneLights.length || !tinselReflections.length) return;

  const nearby = lightIndex(sceneLights);

  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.lineCap = "round";

  for (const s of tinselReflections) {
    const facet = s.n3 * 0.65 + s.shimmerWave * 0.35;
    const thresh = 0.86 - s.sparkle * 0.42;
    if (facet < thresh) continue;

    const hit = findStrongestLight(s, nearby(s.endX, s.endY));
    if (!hit) continue;

    const [lr, lg, lb] = hit.light.rgb;
    const [br, bg, bb] = s.baseRgb;
    const luma = (0.299 * br + 0.587 * bg + 0.114 * bb) / 255;
    const specShare = 0.22 + 0.42 * luma;
    const r = Math.min(255, Math.round((br / 255) * lr * 0.72 + lr * specShare));
    const g = Math.min(255, Math.round((bg / 255) * lg * 0.72 + lg * specShare));
    const b = Math.min(255, Math.round((bb / 255) * lb * 0.72 + lb * specShare));
    const colorStr = `rgb(${r},${g},${b})`;
    const reflScale = 0.42 + 0.58 * luma;
    const facetBoost = Math.min(1, (facet - thresh) / Math.max(0.12, 1 - thresh));
    const alpha = Math.min(0.92, hit.weight * 1.6 * reflScale * (0.45 + 0.55 * facetBoost));

    if (alpha > 0.05) {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = colorStr;
      ctx.lineWidth = s.w * 1.15;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.quadraticCurveTo(s.midX, s.midY, s.endX, s.endY);
      ctx.stroke();
    }

    if (facet > 0.88 && hit.weight > 0.18) {
      drawTinselGlintStar(
        ctx,
        s.endX,
        s.endY,
        s.sr,
        Math.min(0.9, hit.weight * 1.7 * reflScale),
        colorStr,
        1.05,
      );
    }
  }

  ctx.restore();
}
