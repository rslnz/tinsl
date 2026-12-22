import { curveLength, type EffectParams, type Point2D } from "../../shared/index.js";
import type { DecorEffect } from "../../shared/widget/schema.js";
import {
  distanceToEnd,
  hasLocalStyle,
  type JoinedRun,
  joinedRuns,
} from "../../shared/zones/contour-runs.js";
import { type EffectPlan, pointsKey } from "../effect-cache.js";
import {
  hexToRgb,
  mixRgb,
  noise,
  num,
  paletteOf,
  type RenderContext,
  smooth1D,
  smoothstep,
} from "../math.js";

interface CapSample {
  px: number;
  py: number;
  nx: number;
  ny: number;
  hold: number;
  distAlong: number;
  xDir: number;
}

interface CapPatchSample extends CapSample {
  crest: number;
  hang: number;
}

interface CapStyle {
  joinStart?: boolean;
  joinEnd?: boolean;
  h: number;
  step: number;
  jitter: number;
  overhang: number;
  seed: number;
  baseHex: string;
  topCol: string;
  shadeCol: string;
  topPeriod: number;
  hangPeriod: number;
  pocketPeriod: number;
  off1: number;
  off2: number;
  off3: number;
  off4: number;
}

// Snow cap physics & silhouette tuning constants
const SNOW_REPOSE_MIN_DOT = 0.32; // Steepest slope (~71 deg) that still holds snow
const SNOW_REPOSE_FULL_DOT = 0.82; // Gentle slope (~35 deg) with full snow depth
const SNOW_ACTIVE_HOLD_MIN = 0.025;
const SNOW_END_BASE_TAPER = 0.42; // Plumpness retained at horizontal endpoints
const SNOW_DRIP_POCKET_START = 0.3;
const SNOW_DRIP_SHARPNESS_EXP = 1.9;
const SNOW_CREST_NORMAL_WEIGHT = 0.55; // Blend of outward surface normal vs straight up
const SNOW_CREST_UP_WEIGHT = 0.45;

function driftWave(pos: number, period: number, s: number): number {
  const n1 = smooth1D(pos / period, s);
  const n2 = smooth1D(pos / (period * 0.48) + 17.3, s + 31);
  return (n1 * 0.78 + n2 * 0.22) * 2 - 1;
}

function detectClosedWinding(
  pts: readonly Point2D[],
  totalLen: number,
): { isClosed: boolean; useClosedWinding: boolean; windSign: number } {
  const first = pts[0];
  const last = pts[pts.length - 1];
  const isClosed =
    pts.length >= 4 &&
    !!first &&
    !!last &&
    Math.hypot(first[0] - last[0], first[1] - last[1]) < 1.5;

  if (!isClosed) return { isClosed: false, useClosedWinding: false, windSign: 1 };

  let area2 = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (a && b) area2 += a[0] * b[1] - b[0] * a[1];
  }

  if (Math.abs(area2) > totalLen * 8) {
    return { isClosed: true, useClosedWinding: true, windSign: area2 >= 0 ? 1 : -1 };
  }

  return { isClosed: true, useClosedWinding: false, windSign: 1 };
}

function sampleCapSegment(
  a: Point2D,
  b: Point2D,
  step: number,
  walked: number,
  isFirst: boolean,
  useClosedWinding: boolean,
  windSign: number,
  out: CapSample[],
): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const segLen = Math.hypot(dx, dy);
  if (segLen < 0.5) return 0;

  const ux = dx / segLen;
  const uy = dy / segLen;
  const sign = useClosedWinding ? windSign : -ux <= 0 ? 1 : -1;
  const nx = uy * sign;
  const ny = -ux * sign;
  const xDir = dx > 1e-4 ? 1 : dx < -1e-4 ? -1 : 0;
  const hold = smoothstep(SNOW_REPOSE_MIN_DOT, SNOW_REPOSE_FULL_DOT, -ny);
  const steps = Math.max(2, Math.ceil(segLen / step));

  for (let j = isFirst ? 0 : 1; j <= steps; j++) {
    const t = j / steps;
    out.push({
      px: a[0] + dx * t,
      py: a[1] + dy * t,
      nx,
      ny,
      hold,
      distAlong: walked + segLen * t,
      xDir,
    });
  }

  return segLen;
}

function sampleCapPoints(
  pts: readonly Point2D[],
  step: number,
  useClosedWinding: boolean,
  windSign: number,
): CapSample[] {
  const samples: CapSample[] = [];
  let walked = 0;

  for (let s = 1; s < pts.length; s++) {
    const a = pts[s - 1];
    const b = pts[s];
    if (a && b) {
      walked += sampleCapSegment(a, b, step, walked, s === 1, useClosedWinding, windSign, samples);
    }
  }

  return samples;
}

function smoothPass(cur: readonly number[], rad: number, wrap: boolean): number[] {
  const n = cur.length;
  const next = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    let cnt = 0;
    for (let k = i - rad; k <= i + rad; k++) {
      const idx = wrap ? ((k % n) + n) % n : k;
      if (idx >= 0 && idx < n) {
        sum += cur[idx] ?? 0;
        cnt++;
      }
    }

    next[i] = cnt > 0 ? sum / cnt : (cur[i] ?? 0);
  }

  return next;
}

function smoothNumberArray(values: readonly number[], rad: number, wrap: boolean): number[] {
  return smoothPass(smoothPass(values, rad, wrap), rad, wrap);
}

function smoothCapProp(
  samples: CapSample[],
  key: "hold" | "nx" | "ny",
  rad: number,
  isClosed: boolean,
): void {
  const smoothed = smoothNumberArray(
    samples.map((s) => s[key]),
    rad,
    isClosed,
  );
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (s) s[key] = smoothed[i] ?? s[key];
  }
}

function mergeClosedSeam(patches: CapSample[][], samples: readonly CapSample[]): void {
  const firstSample = samples[0];
  const lastSample = samples[samples.length - 1];
  if (
    patches.length < 2 ||
    !firstSample ||
    !lastSample ||
    firstSample.hold <= 0.025 ||
    lastSample.hold <= 0.025
  ) {
    return;
  }

  const first = patches[0];
  const last = patches[patches.length - 1];
  const fDir = first?.find((p) => p.xDir)?.xDir ?? 0;
  const lDir = last?.find((p) => p.xDir)?.xDir ?? 0;
  if (first && last && (!fDir || !lDir || fDir === lDir)) {
    patches.shift();
    patches.pop();
    patches.push([...last, ...first.slice(1)]);
  }
}

interface PatchAccumulator {
  patches: CapSample[][];
  cur: CapSample[] | null;
  xDir: number;
}

function pushCapSampleToPatch(
  acc: PatchAccumulator,
  sm: CapSample,
  prev: CapSample | undefined,
): void {
  if (sm.hold <= SNOW_ACTIVE_HOLD_MIN) {
    if (!acc.cur) return;
    acc.cur.push({ ...sm, hold: 0 });
    if (acc.cur.length >= 3) acc.patches.push(acc.cur);
    acc.cur = null;
    acc.xDir = 0;
    return;
  }

  if (acc.cur && acc.xDir && sm.xDir && sm.xDir !== acc.xDir) {
    if (acc.cur.length >= 2) acc.patches.push(acc.cur);
    acc.cur = prev ? [prev, sm] : [sm];
    acc.xDir = sm.xDir;
    return;
  }

  if (!acc.cur) {
    acc.cur = prev ? [{ ...prev, hold: 0 }] : [];
  }

  acc.cur.push(sm);
  if (sm.xDir) acc.xDir = sm.xDir;
}

function splitCapPatches(samples: readonly CapSample[], isClosed: boolean): CapSample[][] {
  const acc: PatchAccumulator = { patches: [], cur: null, xDir: 0 };

  for (let i = 0; i < samples.length; i++) {
    const sm = samples[i];
    if (sm) pushCapSampleToPatch(acc, sm, i > 0 ? samples[i - 1] : undefined);
  }

  if (acc.cur && acc.cur.length >= 2) acc.patches.push(acc.cur);
  if (isClosed) mergeClosedSeam(acc.patches, samples);
  return acc.patches;
}

function buildCapPatchSamples(
  patch: readonly CapSample[],
  pDist: readonly number[],
  patchLen: number,
  minY: number,
  ySpan: number,
  tiltFactor: number,
  st: CapStyle,
): CapPatchSample[] {
  const firstP = patch[0];
  const lastP = patch[patch.length - 1];
  const endLen = Math.min(patchLen * 0.35, Math.max(12, st.h * 1.35));

  const samples: CapPatchSample[] = patch.map((sm, idx) => {
    const d = pDist[idx] ?? 0;
    const edgeDist = distanceToEnd(d, patchLen, st.joinStart, st.joinEnd);
    const u = Math.min(1, edgeDist / endLen);
    const endHold = idx < patch.length / 2 ? (firstP?.hold ?? 0) : (lastP?.hold ?? 0);
    const baseTaper = SNOW_END_BASE_TAPER * endHold;
    const taper = baseTaper + (1 - baseTaper) * u ** 0.55;

    let bowlBoost = 1;
    const prev = patch[idx - 1];
    const next = patch[idx + 1];
    if (prev && next) {
      const curv = (sm.py - (prev.py + next.py) * 0.5) / Math.max(1, st.step);
      bowlBoost = 1 + Math.max(-0.08, Math.min(0.22, curv * 0.45));
    }

    const elev = ySpan > 3 ? (sm.py - minY) / ySpan : 0.5;
    const slide = 1 + tiltFactor * (elev - 0.5) * 0.7;
    const w1 = driftWave(sm.distAlong + st.off1, st.topPeriod, st.seed + 7);
    const baseWave = smooth1D((sm.distAlong + st.off2) / st.hangPeriod, st.seed + 59);
    const pocket = smooth1D((sm.distAlong + st.off3) / st.pocketPeriod, st.seed + 97);
    const env = smooth1D((sm.distAlong + st.off4) / (st.hangPeriod * 2.1), st.seed + 131);

    const crest =
      st.h *
      sm.hold *
      slide *
      bowlBoost *
      taper *
      Math.max(0.28, 0.82 + w1 * (0.06 + st.jitter * 0.44));
    const drip =
      Math.max(0, (pocket - SNOW_DRIP_POCKET_START) / (1 - SNOW_DRIP_POCKET_START)) **
      SNOW_DRIP_SHARPNESS_EXP;
    const lip =
      0.36 * (1 - st.jitter * 0.72) +
      (0.06 + st.jitter * 0.36) * baseWave +
      drip * (0.15 + st.jitter * 1.85) * (0.45 + 0.75 * env);
    const hang =
      st.overhang > 0
        ? st.h * st.overhang * sm.hold * slide * taper * lip
        : st.h * 0.08 * sm.hold * taper;

    return { ...sm, crest, hang };
  });

  const crests = smoothNumberArray(
    samples.map((s) => s.crest),
    Math.max(1, Math.min(5, Math.round((st.h * 0.35) / st.step))),
    false,
  );
  const hangs = smoothNumberArray(
    samples.map((s) => s.hang),
    Math.max(1, Math.min(3, Math.round((st.h * 0.2) / st.step))),
    false,
  );
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (s) {
      s.crest = crests[i] ?? s.crest;
      s.hang = hangs[i] ?? s.hang;
    }
  }

  return samples;
}

function buildCapEndDrape(
  end: CapPatchSample | undefined,
  adj: CapPatchSample | undefined,
  dir: -1 | 1,
  patchLen: number,
  h: number,
  overhang: number,
): Point2D[] {
  if (!end || !adj) return [];
  const scale = smoothstep(0.15, 0.55, end.hold);
  if (scale <= 0.05) return [];

  const dx = dir === -1 ? adj.px - end.px : end.px - adj.px;
  const dy = dir === -1 ? adj.py - end.py : end.py - adj.py;
  const d = Math.hypot(dx, dy) || 1;
  const ux = (dx / d) * dir;
  const uy = (dy / d) * dir;
  const ext = Math.min(h * (0.28 + overhang * 0.22), patchLen * 0.12) * scale;
  const drop = Math.max(h * 0.2, end.hang * 1.1 + h * overhang * 0.38) * scale;
  const pDrop: Point2D = [end.px + ux * (ext * 0.72), end.py + uy * (ext * 0.72) + drop];
  const pOuter: Point2D = [end.px + ux * ext, end.py + uy * ext - end.crest * 0.15];
  return dir === -1 ? [pDrop, pOuter] : [pOuter, pDrop];
}

function strokeCapHighlight(
  ctx: CanvasRenderingContext2D,
  topPts: readonly Point2D[],
  h: number,
): void {
  const topFirst = topPts[0];
  if (!topFirst) return;
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(topFirst[0], topFirst[1] + h * 0.08);
  for (let i = 1; i < topPts.length - 1; i++) {
    const a = topPts[i];
    const b = topPts[i + 1];
    if (a && b) {
      ctx.quadraticCurveTo(a[0], a[1] + h * 0.08, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + h * 0.08);
    }
  }

  ctx.strokeStyle = "rgba(255, 255, 255, 0.6)";
  ctx.lineWidth = Math.max(1.2, h * 0.12);
  ctx.stroke();
  ctx.restore();
}

function paintCapRing(
  ctx: CanvasRenderingContext2D,
  ring: readonly Point2D[],
  topPts: readonly Point2D[],
  st: CapStyle,
): void {
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (!first || !last) return;

  let gMinY = Infinity;
  let gMaxY = -Infinity;
  for (const [, y] of ring) {
    if (y < gMinY) gMinY = y;
    if (y > gMaxY) gMaxY = y;
  }

  const grad = ctx.createLinearGradient(0, gMinY, 0, Math.max(gMinY + 2, gMaxY));
  grad.addColorStop(0, st.topCol);
  grad.addColorStop(0.62, st.baseHex);
  grad.addColorStop(1, st.shadeCol);

  ctx.beginPath();
  ctx.moveTo((last[0] + first[0]) / 2, (last[1] + first[1]) / 2);
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i];
    const next = ring[(i + 1) % ring.length];
    if (p && next) {
      ctx.quadraticCurveTo(p[0], p[1], (p[0] + next[0]) / 2, (p[1] + next[1]) / 2);
    }
  }

  ctx.closePath();

  ctx.save();
  ctx.shadowColor = "rgba(15, 28, 46, 0.22)";
  ctx.shadowBlur = Math.max(3, st.h * 0.28);
  ctx.shadowOffsetY = Math.max(1, st.h * 0.1);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  strokeCapHighlight(ctx, topPts, st.h);
}

function measureCapPatch(patch: readonly CapSample[]): {
  patchLen: number;
  pDist: number[];
  minY: number;
  maxY: number;
} {
  let patchLen = 0;
  const pDist: number[] = [0];
  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < patch.length; i++) {
    const sm = patch[i];
    if (!sm) continue;
    if (sm.py < minY) minY = sm.py;
    if (sm.py > maxY) maxY = sm.py;
    const prev = i > 0 ? patch[i - 1] : undefined;
    if (prev) {
      patchLen += Math.hypot(sm.px - prev.px, sm.py - prev.py);
      pDist.push(patchLen);
    }
  }

  return { patchLen, pDist, minY, maxY };
}

function renderCapPatch(plan: EffectPlan, patch: readonly CapSample[], st: CapStyle): void {
  const firstP = patch[0];
  const lastP = patch[patch.length - 1];
  if (patch.length < 2 || !firstP || !lastP) return;

  const { patchLen, pDist, minY, maxY } = measureCapPatch(patch);
  if (patchLen < 2) return;

  const ySpan = maxY - minY;
  const isMonotonicTilt = ySpan > 3 && Math.abs(lastP.py - firstP.py) > ySpan * 0.72;
  const tiltFactor = isMonotonicTilt ? Math.min(1, ySpan / Math.max(40, patchLen * 0.16)) : 0;
  const pSamples = buildCapPatchSamples(patch, pDist, patchLen, minY, ySpan, tiltFactor, st);

  const topPts: Point2D[] = pSamples.map((s) => {
    const bx = s.nx * SNOW_CREST_NORMAL_WEIGHT;
    const by = s.ny * SNOW_CREST_NORMAL_WEIGHT - SNOW_CREST_UP_WEIGHT;
    const bl = Math.hypot(bx, by) || 1;
    return [s.px + (bx / bl) * s.crest, s.py + (by / bl) * s.crest];
  });
  const botPts: Point2D[] = pSamples.map((s) => [s.px, s.py + s.hang]);
  const ring: Point2D[] = [
    ...(st.joinStart
      ? topPts.slice(0, 1)
      : buildCapEndDrape(pSamples[0], pSamples[1], -1, patchLen, st.h, st.overhang)),
    ...topPts,
    ...(st.joinEnd
      ? topPts.slice(-1)
      : buildCapEndDrape(
          pSamples[pSamples.length - 1],
          pSamples[pSamples.length - 2],
          1,
          patchLen,
          st.h,
          st.overhang,
        )),
    ...(st.joinEnd ? botPts.slice(-1) : []),
    ...botPts.slice().reverse(),
    ...(st.joinStart ? botPts.slice(0, 1) : []),
  ];

  plan.base(ring, Math.max(12, st.h), (ctx) => paintCapRing(ctx, ring, topPts, st));
}

export function drawCap(
  rc: RenderContext,
  layer: DecorEffect,
  pts: readonly Point2D[],
  seed: number,
): void {
  const key = `cap|${layer.id}|${seed}|${pointsKey(pts)}|${layer.size ?? ""}|${layer.jitter ?? ""}|${layer.overhang ?? ""}|${paletteOf(layer, "#f1f8ff")[0] ?? ""}`;
  rc.cache.effects.draw(rc, key, (plan) => {
    if (!hasLocalStyle(layer)) return prepareCap(plan, layer, pts, seed);
    const winding = detectClosedWinding(pts, curveLength(pts));
    for (const run of joinedRuns(pts, layer)) {
      prepareCap(plan, { ...layer, ...run.patch }, run.points, seed, winding, run);
    }
  });
}

function prepareCap(
  plan: EffectPlan,
  layer: EffectParams,
  pts: readonly Point2D[],
  seed: number,
  source?: ReturnType<typeof detectClosedWinding>,
  run?: JoinedRun,
) {
  const totalLen = curveLength(pts);
  if (totalLen < 2) return;

  const h = num(layer.size, 18, 2, 240);
  const baseHex = paletteOf(layer, "#f1f8ff")[0] ?? "#f1f8ff";
  const rgb = hexToRgb(baseHex, [241, 248, 255]);
  const step = Math.max(3, Math.min(6, h * 0.22));
  const winding = source ?? detectClosedWinding(pts, totalLen);
  const isClosed = winding.isClosed && (!run || (run.start === 0 && run.end === 1));
  const { useClosedWinding, windSign } = winding;

  const samples = sampleCapPoints(pts, step, useClosedWinding, windSign);
  if (samples.length < 2) return;

  const normRad = Math.max(1, Math.min(4, Math.round((h * 0.3) / step)));
  smoothCapProp(samples, "hold", normRad, isClosed);
  smoothCapProp(samples, "nx", normRad, isClosed);
  smoothCapProp(samples, "ny", normRad, isClosed);
  for (const sm of samples) {
    sm.distAlong += run?.offset ?? 0;
    const nl = Math.hypot(sm.nx, sm.ny) || 1;
    sm.nx /= nl;
    sm.ny /= nl;
  }

  const style: CapStyle = {
    h,
    step,
    jitter: num(layer.jitter, 40, 0, 100) / 100,
    overhang: num(layer.overhang, 35, 0, 100) / 100,
    seed,
    baseHex,
    topCol: mixRgb(rgb, [255, 255, 255], 0.55),
    shadeCol: mixRgb(rgb, [152, 184, 214], 0.34),
    topPeriod: Math.max(85, h * 5.2),
    hangPeriod: Math.max(68, h * 3.8),
    pocketPeriod: Math.max(46, h * 2.4),
    off1: noise(1, seed) * 140,
    off2: noise(2, seed) * 140,
    off3: noise(3, seed) * 140,
    off4: noise(4, seed) * 140,
  };

  for (const patch of splitCapPatches(samples, isClosed)) {
    renderCapPatch(plan, patch, {
      ...style,
      joinStart: run?.joinStart && patch[0] === samples[0],
      joinEnd: run?.joinEnd && patch.at(-1) === samples.at(-1),
    });
  }
}
