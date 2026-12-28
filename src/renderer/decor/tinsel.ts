import { curveLength } from "../../shared/geometry/geometry.js";
import { distribute, type EffectParams, type Point2D } from "../../shared/index.js";
import type { DecorEffect } from "../../shared/widget/schema.js";
import { tinselPath } from "../../shared/zones/contour-runs.js";
import { slice } from "../../shared/zones/geometry.js";
import { drawGlintCross, sampleCurve, shapeCurve, strokeCurve } from "../canvas.js";
import { type EffectPlan, pointsKey } from "../effect-cache.js";
import { lightIndex } from "../lights/indices.js";
import { hexToRgb, mixRgb, noise, num, paletteOf } from "../math.js";
import type {
  RenderContext,
  Rgb,
  SceneLight,
  SmoothCurve,
  TinselReflection,
} from "../render-cache.js";
import {
  buildFoil,
  drawFoil,
  pompomFoil,
  TINSEL_TWIST_FREQ,
  type TinselRunStyle,
} from "./tinsel-foil.js";

const TINSEL_RADIUS_RATIO = 0.52;
const TINSEL_MULTI_STRAND_SCALE = 0.72;
const TINSEL_UNDER_STEP_SCALE = 1.1;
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

export function drawTinsel(
  rc: RenderContext,
  layer: DecorEffect,
  pts: SmoothCurve,
  seed: number,
): void {
  const key = `tinsel|${layer.id}|${seed}|${pointsKey(pts)}|${Number(!!pts._smooth)}|${layer.size ?? ""}|${layer.fullness ?? ""}|${layer.jitter ?? ""}|${layer.sparkle ?? ""}|${layer.colorMode ?? ""}|${paletteOf(layer, "#8cc9a3").join(",")}|${layer.wireStyle ?? ""}|${layer.wireShape ?? ""}|${layer.interval ?? ""}|${layer.sag ?? ""}|${layer.spansCount ?? ""}`;

  rc.cache.effects.draw(rc, key, (plan) => prepareTinsel(plan, layer, pts, seed));
}

function strandStyle(layer: EffectParams) {
  const size = num(layer.size, 22, 6, 80);
  const radius = size * TINSEL_RADIUS_RATIO;
  const palette = paletteOf(layer, "#8cc9a3");
  const fullness = num(layer.fullness, 100, 50, 150) / 100;

  const paletteRgb: Rgb[] = palette.map((hex) => hexToRgb(hex, [120, 185, 145]));
  const baseRgb: Rgb = paletteRgb[0] ?? [120, 185, 145];
  const st: TinselRunStyle = {
    subRadius: radius,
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

  return { st, radius, fullness };
}

function prepareTinsel(plan: EffectPlan, layer: DecorEffect, pts: SmoothCurve, seed: number) {
  const { st, radius, fullness } = strandStyle(layer);
  if (pts.length === 1 && pts[0]) {
    const foil = pompomFoil(pts[0], seed, st, fullness);
    const [x, y] = pts[0];
    plan.frame((rc) => {
      rc.ctx.fillStyle = st.coreDark;
      rc.ctx.beginPath();
      rc.ctx.arc(x, y, radius * 0.36, 0, Math.PI * 2);
      rc.ctx.fill();
      drawFoil(rc, foil);
    });
    return;
  }

  prepareStrands(plan, layer, pts, seed, st);
}

function prepareStrands(
  plan: EffectPlan,
  layer: DecorEffect,
  pts: SmoothCurve,
  seed: number,
  style: TinselRunStyle,
) {
  const radius = style.subRadius;
  const { curve: rawCurve, runs } = tinselPath(pts, layer, pts._smooth);
  const wShape = layer.wireShape || "straight";
  const baseCurve = shapeCurve(rawCurve, wShape, seed, Math.max(0.85, radius / 12));
  const curves = buildTinselCurves(baseCurve, layer.wireStyle || "single", radius, seed);

  curves.forEach((curve, index) => {
    const runSeed = seed + index * 97;
    if (!runs) {
      prepareRun(plan, curve, index, runSeed, style, curves.length);
      return;
    }

    const section = slice(curve),
      length = curveLength(curve);
    for (const { start, end, patch } of runs) {
      const local = patch ? strandStyle({ ...layer, ...patch }).st : style;
      prepareRun(
        plan,
        section(start * length, end * length),
        index,
        runSeed + Math.round(start * 10000),
        local,
        curves.length,
      );
    }
  });
}

function prepareRun(
  plan: EffectPlan,
  curve: Point2D[],
  index: number,
  seed: number,
  style: TinselRunStyle,
  count: number,
) {
  const st =
    count > 1 ? { ...style, subRadius: style.subRadius * TINSEL_MULTI_STRAND_SCALE } : style;
  const foil = buildFoil(curve, index, seed, st);
  plan.frame(({ ctx }) => strokeCurve(ctx, curve, st.coreDark, Math.max(2, st.subRadius * 0.42)));
  prepareUnderlayer(plan, curve, seed, st);
  plan.frame((rc) => drawFoil(rc, foil));
}

function reflectionIndex(lights: readonly SceneLight[]) {
  const active: SceneLight[] = [];
  // Even at the center, a dim bulb may fall below the threshold.
  for (const light of lights) {
    const a = Math.max(0, light.a) ** TINSEL_LIGHT_RESPONSE_EXP;
    if (a >= TINSEL_MIN_REFLECTION_WEIGHT) active.push({ ...light, a });
  }

  return lightIndex(active);
}

function findStrongestLight(
  x: number,
  y: number,
  sceneLights: readonly SceneLight[],
): { light: SceneLight; weight: number } | null {
  let bestL: SceneLight | null = null;
  let bestW = 0;

  for (const L of sceneLights) {
    const dx = x - L.x;
    const dy = y - L.y;
    const d2 = dx * dx + dy * dy;
    if (d2 >= L.rad * L.rad) continue;

    const f = 1 - Math.sqrt(d2) / L.rad;
    const wgt = f * f * L.a;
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

  const nearby = reflectionIndex(sceneLights);

  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.lineCap = "round";

  for (const { strands, scale } of tinselReflections) {
    if (scale !== 1) {
      ctx.save();
      ctx.scale(scale, scale);
    }

    drawReflections(ctx, strands, scale, nearby);
    if (scale !== 1) ctx.restore();
  }

  ctx.restore();
}

function drawReflections(
  ctx: CanvasRenderingContext2D,
  strands: TinselReflection[],
  scale: number,
  nearby: ReturnType<typeof reflectionIndex>,
) {
  for (const s of strands) {
    const facet = s.n3 * 0.65 + s.shimmerWave * 0.35;
    const thresh = 0.86 - s.sparkle * 0.42;
    if (facet < thresh) continue;

    // Lights from all layers share the scene coordinate system.
    const x = s.endX * scale;
    const y = s.endY * scale;
    const hit = findStrongestLight(x, y, nearby(x, y));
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
      drawGlintCross(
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
}
