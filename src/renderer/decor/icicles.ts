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

interface IcicleRawPt {
  x: number;
  y: number;
  d: number;
  hold: number;
  xDir: number;
}

interface IcicleRimPt {
  x: number;
  y: number;
  hold: number;
  dGlobal: number;
  topH: number;
  botH: number;
}

interface IcicleItem {
  d: number;
  x: number;
  y: number;
  botH: number;
  len: number;
  hw: number;
  rootHW: number;
  bend: number;
  shapeKind: number;
  ribs: number;
  ribAmp: number;
  phase: number;
  dL: number;
  dR: number;
}

interface IcicleSpec {
  d: number;
  scaleLen: number;
  scaleW: number;
  idxSeed: number;
}

interface IciclePalette {
  baseHex: string;
  frostCol: string;
  midCol: string;
  deepCol: string;
  tipCol: string;
}

// Icicle formation & crystal silhouette tuning constants
const ICICLE_HORIZ_MIN = 0.28; // Vertical walls steeper than this skip icicle formation
const ICICLE_HORIZ_FULL = 0.74;
const ICICLE_ROOT_WIDTH_SCALE = 1.45; // Concave fillet width where shaft meets icy ledge
const ICICLE_TWIN_CHANCE = 0.32;
const ICICLE_FILL_ALPHA = 0.84;
const ICICLE_FACET_SHADOW_ALPHA = 0.34;
const ICICLE_SPECULAR_RIDGE_ALPHA = 0.82;
const ICICLE_SPARKLE_THRESHOLD = 0.9;

function appendRawIcicleSegment(
  a: Point2D,
  b: Point2D,
  rawStep: number,
  acc: number,
  isFirst: boolean,
  out: IcicleRawPt[],
): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const segLen = Math.hypot(dx, dy);
  if (segLen < 0.5) return 0;

  const hold = smoothstep(ICICLE_HORIZ_MIN, ICICLE_HORIZ_FULL, Math.abs(dx) / segLen);
  const xDir = dx > 1e-4 ? 1 : dx < -1e-4 ? -1 : 0;
  const steps = Math.max(2, Math.ceil(segLen / rawStep));
  for (let j = isFirst ? 0 : 1; j <= steps; j++) {
    const t = j / steps;
    out.push({ x: a[0] + dx * t, y: a[1] + dy * t, d: acc + segLen * t, hold, xDir });
  }

  return segLen;
}

function sampleRawIciclePts(pts: readonly Point2D[], totalLen: number): IcicleRawPt[] {
  const rawStep = Math.max(3, Math.min(6, totalLen / 80));
  const raw: IcicleRawPt[] = [];
  let acc = 0;

  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (a && b) acc += appendRawIcicleSegment(a, b, rawStep, acc, i === 1, raw);
  }

  return raw;
}

// Join the rim before outlining it so the closing vertex cannot draw a vertical seam.
function joinRim(patches: IcicleRawPt[][], length: number) {
  const first = patches[0],
    last = patches.at(-1);
  const a = first?.[0],
    b = last?.at(-1);
  if (!first || !last || first === last || !a || !b) return;
  if (
    a.d !== 0 ||
    Math.abs(b.d - length) > 1e-6 ||
    a.xDir !== b.xDir ||
    Math.hypot(a.x - b.x, a.y - b.y) > 1e-6
  )
    return;
  patches.pop();
  patches[0] = [...last, ...first.slice(1).map((point) => ({ ...point, d: point.d + length }))];
}

function splitIciclePatches(pts: readonly Point2D[], totalLen: number): IcicleRawPt[][] {
  const patches: IcicleRawPt[][] = [];
  let cur: IcicleRawPt[] | null = null;
  let curDir = 0;
  const flush = () => {
    if (cur && cur.length >= 2) patches.push(cur);
    cur = null;
    curDir = 0;
  };

  for (const r of sampleRawIciclePts(pts, totalLen)) {
    if (r.hold <= 0.04) {
      flush();
      continue;
    }

    if (cur && curDir && r.xDir && r.xDir !== curDir) {
      flush();
      cur = [r];
      curDir = r.xDir;
      continue;
    }

    if (!cur) cur = [];
    cur.push(r);
    if (r.xDir) curDir = r.xDir;
  }

  flush();
  joinRim(patches, totalLen);
  return patches;
}

function buildIcicleRimSampler(
  patch: readonly IcicleRawPt[],
  rimBaseH: number,
  rimOff: number,
  seed: number,
  run?: JoinedRun,
): { pLen: number; rimAt: (d: number) => IcicleRimPt | null } {
  const segs: Array<{ a: IcicleRawPt; b: IcicleRawPt; len: number; start: number; end: number }> =
    [];
  let pLen = 0;

  for (let i = 1; i < patch.length; i++) {
    const a = patch[i - 1];
    const b = patch[i];
    if (!a || !b) continue;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 0.001) continue;
    segs.push({ a, b, len, start: pLen, end: pLen + len });
    pLen += len;
  }

  const joined = (point?: IcicleRawPt) => {
    if (!run || !point) return false;
    return point.d < 1e-6 ? run.joinStart : Math.abs(point.d - run.length) < 1e-6 && run.joinEnd;
  };

  const left = joined(patch[0]),
    right = joined(patch.at(-1));
  const rimAt = (d: number): IcicleRimPt | null => {
    const cl = Math.max(0, Math.min(pLen, d));
    const sg = segs.find((s, i) => cl <= s.end || i === segs.length - 1);
    if (!sg) return null;
    const t = (cl - sg.start) / sg.len;
    const hold = sg.a.hold + (sg.b.hold - sg.a.hold) * t;
    const dGlobal = (run?.offset ?? 0) + sg.a.d + (sg.b.d - sg.a.d) * t;
    const edgeU = Math.max(
      0,
      Math.min(1, distanceToEnd(cl, pLen, left, right) / Math.max(10, rimBaseH * 2.2)),
    );
    const rh = rimBaseH * hold * (0.2 + 0.8 * Math.sqrt(edgeU));
    const wTop = smooth1D(dGlobal / Math.max(24, rimBaseH * 3.4) + rimOff, seed + 101);
    const wBot = smooth1D(dGlobal / Math.max(18, rimBaseH * 2.4) + rimOff, seed + 137);
    return {
      x: sg.a.x + (sg.b.x - sg.a.x) * t,
      y: sg.a.y + (sg.b.y - sg.a.y) * t,
      hold,
      dGlobal,
      topH: rh * (0.28 + wTop * 0.34),
      botH: rh * (0.48 + wBot * 0.55),
    };
  };

  return { pLen, rimAt };
}

function generateIcicleSpecs(
  pIdx: number,
  pLen: number,
  pCount: number,
  baseHalfW: number,
  jitter: number,
  seed: number,
): IcicleSpec[] {
  const step = pLen / pCount;
  const specs: IcicleSpec[] = [];

  for (let i = 0; i < pCount; i++) {
    const idxSeed = pIdx * 200 + i;
    const d = (i + 0.5 + (noise(idxSeed * 11 + 1, seed) - 0.5) * 0.62 * jitter) * step;
    if (d < 3 || d > pLen - 3) continue;
    specs.push({ d, scaleLen: 1, scaleW: 1, idxSeed });

    if (jitter > 0.18 && noise(idxSeed * 11 + 19, seed + 79) < ICICLE_TWIN_CHANCE) {
      const side = noise(idxSeed * 11 + 21, seed + 83) > 0.5 ? 1 : -1;
      const d2 = d + side * Math.max(3.5, Math.min(step * 0.36, baseHalfW * 1.65));
      if (d2 > 3 && d2 < pLen - 3) {
        specs.push({
          d: d2,
          scaleLen: 0.26 + noise(idxSeed * 11 + 25, seed + 97) * 0.32,
          scaleW: 0.72,
          idxSeed: idxSeed + 1000,
        });
      }
    }
  }

  specs.sort((a, b) => a.d - b.d);
  return specs;
}

function materializeIcicle(
  sp: IcicleSpec,
  pt: IcicleRimPt,
  pLen: number,
  maxLen: number,
  baseHalfW: number,
  jitter: number,
  clusterOff: number,
  seed: number,
): IcicleItem {
  const edgeU = Math.min(1, Math.min(sp.d, pLen - sp.d) / Math.max(12, maxLen * 0.45));
  const edgeTaper = 0.42 + 0.58 * Math.sqrt(edgeU);
  const cluster = smooth1D(pt.dGlobal / Math.max(55, maxLen * 1.6) + clusterOff, seed + 23);
  const r1 = noise(sp.idxSeed * 11 + 3, seed + 7);
  const r2 = noise(sp.idxSeed * 11 + 5, seed + 17);
  const skewed = r1 ** (1.35 + jitter * 0.9) * 0.72 + cluster * 0.42;
  const lenMix = (1 - jitter) * (0.72 + r1 * 0.28) + jitter * Math.min(1.12, 0.14 + skewed * 1.05);
  const len = Math.max(5, maxLen * pt.hold * edgeTaper * lenMix * sp.scaleLen);

  const shapeRoll = noise(sp.idxSeed * 11 + 7, seed + 31);
  const shapeKind = len < maxLen * 0.24 ? 2 : shapeRoll < 0.54 ? 0 : shapeRoll < 0.85 ? 1 : 2;
  const shapeW = shapeKind === 1 ? 0.72 : shapeKind === 2 ? 1.24 : 1.0;
  const hw = Math.max(
    1.6,
    Math.min(
      baseHalfW *
        shapeW *
        (0.76 + r2 * 0.48) *
        sp.scaleW *
        (0.45 + 0.55 * Math.min(1, len / maxLen)),
      len * (shapeKind === 2 ? 0.42 : 0.28),
    ),
  );
  const rootHW = hw * ICICLE_ROOT_WIDTH_SCALE;
  const isRibbed = shapeKind === 0;

  return {
    d: sp.d,
    x: pt.x,
    y: pt.y,
    botH: pt.botH,
    len,
    hw,
    rootHW,
    bend: (noise(sp.idxSeed * 11 + 9, seed + 41) - 0.5) * hw * (shapeKind === 1 ? 0.8 : 0.4),
    shapeKind,
    ribs: isRibbed ? 2 + Math.floor(noise(sp.idxSeed * 11 + 13, seed + 53) * 3) : 0,
    ribAmp: isRibbed ? hw * (0.14 + noise(sp.idxSeed * 11 + 15, seed + 59) * 0.12) : 0,
    phase: noise(sp.idxSeed * 11 + 17, seed + 61),
    dL: Math.max(1, sp.d - rootHW),
    dR: Math.min(pLen - 1, sp.d + rootHW),
  };
}

function pushMergedIcicle(merged: IcicleItem[], ic: IcicleItem): void {
  const prev = merged[merged.length - 1];
  if (prev) {
    if (ic.d - prev.d < Math.max(3, (prev.hw + ic.hw) * 0.75)) {
      if (ic.len > prev.len) merged[merged.length - 1] = ic;
      return;
    }

    if (ic.dL < prev.dR) {
      const mid = (prev.d + ic.d) * 0.5;
      prev.dR = mid;
      ic.dL = mid;
    }
  }

  merged.push(ic);
}

function buildMergedIcicles(
  pIdx: number,
  pLen: number,
  pCount: number,
  maxLen: number,
  thick: number,
  jitter: number,
  clusterOff: number,
  seed: number,
  rimAt: (d: number) => IcicleRimPt | null,
): IcicleItem[] {
  const baseHalfW = Math.max(2.4, Math.min((pLen / pCount) * 0.44, maxLen * 0.145) * thick);
  const specs =
    pCount === 1
      ? [{ d: pLen / 2, scaleLen: 1, scaleW: 1, idxSeed: 0 }]
      : generateIcicleSpecs(pIdx, pLen, pCount, baseHalfW, jitter, seed);
  const merged: IcicleItem[] = [];

  for (const sp of specs) {
    const pt = rimAt(sp.d);
    if (!pt || pt.hold < 0.08) continue;
    const ic = materializeIcicle(sp, pt, pLen, maxLen, baseHalfW, jitter, clusterOff, seed);
    pushMergedIcicle(merged, ic);
  }

  return merged;
}

function appendIcicleShaft(
  ic: IcicleItem,
  rimAt: (d: number) => IcicleRimPt | null,
  botPts: Point2D[],
): void {
  const yRoot = ic.y + ic.botH;
  const leftRootPt = rimAt(ic.dL);
  const rightRootPt = rimAt(ic.dR);
  if (leftRootPt) botPts.push([leftRootPt.x, leftRootPt.y + leftRootPt.botH]);

  const stations = ic.shapeKind === 0 ? 6 : 4;
  const profileExp = ic.shapeKind === 2 ? 0.6 : ic.shapeKind === 1 ? 1.06 : 0.84;
  const leftFlank: Point2D[] = [];
  const rightFlank: Point2D[] = [];

  for (let k = 1; k < stations; k++) {
    const t = k / stations;
    const cy = yRoot + ic.len * t;
    const cx = ic.x + ic.bend * (t * t);
    const profile = (1 - t) ** profileExp;
    const ribBase = t * Math.PI * ic.ribs + ic.phase * 6.28;
    const wL = ic.ribs > 0 ? Math.sin(ribBase) * ic.ribAmp * (1 - t * 0.45) : 0;
    const wR = ic.ribs > 0 ? Math.sin(ribBase + 1.1) * ic.ribAmp * (1 - t * 0.45) : 0;
    leftFlank.push([cx - Math.max(0.4, ic.hw * profile + wL), cy]);
    rightFlank.push([cx + Math.max(0.4, ic.hw * profile + wR), cy]);
  }

  botPts.push([ic.x - ic.hw * 1.06, yRoot + ic.len * 0.08], ...leftFlank);
  const tipX = ic.x + ic.bend;
  const tipY = yRoot + ic.len;
  if (ic.shapeKind === 2) {
    botPts.push(
      [tipX - ic.hw * 0.24, tipY - ic.hw * 0.12],
      [tipX, tipY],
      [tipX + ic.hw * 0.24, tipY - ic.hw * 0.12],
    );
  } else {
    botPts.push([tipX, tipY]);
  }

  botPts.push(...rightFlank.reverse(), [ic.x + ic.hw * 1.06, yRoot + ic.len * 0.08]);
  if (rightRootPt) botPts.push([rightRootPt.x, rightRootPt.y + rightRootPt.botH]);
}

function buildIcicleContour(
  pLen: number,
  merged: readonly IcicleItem[],
  rimAt: (d: number) => IcicleRimPt | null,
): { topPts: Point2D[]; botPts: Point2D[] } {
  const topPts: Point2D[] = [];
  const topStep = Math.max(4, Math.min(8, pLen / 40));
  const steps = Math.ceil(pLen / topStep);
  for (let i = 0; i <= steps; i++) {
    const pt = rimAt((i * pLen) / steps);
    if (pt) topPts.push([pt.x, pt.y - pt.topH]);
  }

  const botPts: Point2D[] = [];
  const emitRimSpan = (dStart: number, dEnd: number) => {
    if (dEnd - dStart < 1) return;
    const spanSteps = Math.max(1, Math.ceil((dEnd - dStart) / 8));
    for (let k = 0; k <= spanSteps; k++) {
      const pt = rimAt(dStart + ((dEnd - dStart) * k) / spanSteps);
      if (pt) botPts.push([pt.x, pt.y + pt.botH]);
    }
  };

  let cursor = 0;
  for (const ic of merged) {
    emitRimSpan(cursor, ic.dL);
    appendIcicleShaft(ic, rimAt, botPts);
    cursor = ic.dR;
  }

  emitRimSpan(cursor, pLen);

  return { topPts, botPts };
}

function traceUnifiedIciclePath(
  ctx: CanvasRenderingContext2D,
  topPts: readonly Point2D[],
  botPts: readonly Point2D[],
): void {
  const t0 = topPts[0];
  if (!t0) return;
  ctx.beginPath();
  ctx.moveTo(t0[0], t0[1]);
  for (let i = 1; i < topPts.length; i++) {
    const tp = topPts[i];
    if (tp) ctx.lineTo(tp[0], tp[1]);
  }

  const rev = botPts.slice().reverse();
  const r0 = rev[0];
  if (r0) ctx.lineTo(r0[0], r0[1]);
  for (let i = 1; i < rev.length - 1; i++) {
    const p = rev[i];
    const n = rev[i + 1];
    if (p && n) ctx.quadraticCurveTo(p[0], p[1], (p[0] + n[0]) * 0.5, (p[1] + n[1]) * 0.5);
  }

  const rLast = rev[rev.length - 1];
  if (rLast) ctx.lineTo(rLast[0], rLast[1]);
  ctx.closePath();
}

function drawIcicleFacets(
  ctx: CanvasRenderingContext2D,
  merged: readonly IcicleItem[],
  deepCol: string,
): void {
  for (const ic of merged) {
    const yRoot = ic.y + ic.botH * 0.5;
    const tipX = ic.x + ic.bend;
    const tipY = ic.y + ic.botH + ic.len;

    ctx.globalAlpha = ICICLE_FACET_SHADOW_ALPHA;
    ctx.fillStyle = deepCol;
    ctx.beginPath();
    ctx.moveTo(ic.x + ic.hw * 0.05, yRoot);
    ctx.lineTo(ic.x + ic.rootHW * 1.1, yRoot);
    ctx.lineTo(tipX + ic.hw * 0.35, tipY);
    ctx.lineTo(tipX, tipY);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = ICICLE_SPECULAR_RIDGE_ALPHA;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(0.9, ic.hw * 0.24);
    ctx.beginPath();
    ctx.moveTo(ic.x - ic.hw * 0.44, yRoot + ic.len * 0.05);
    ctx.quadraticCurveTo(
      ic.x - ic.hw * 0.2 + ic.bend * 0.38,
      yRoot + ic.len * 0.5,
      tipX - ic.hw * 0.04,
      tipY - ic.len * 0.08,
    );
    ctx.stroke();

    if (ic.len > 18) {
      ctx.globalAlpha = 0.46;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(
        tipX - ic.hw * 0.04,
        yRoot + ic.len * 0.84,
        Math.max(0.8, ic.hw * 0.16),
        Math.max(2, ic.len * 0.11),
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    if (ic.len > 24 && ic.hw > 2) {
      ctx.globalAlpha = 0.25;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = Math.max(0.7, ic.hw * 0.12);
      const fracs = ic.shapeKind === 0 ? [0.26, 0.48, 0.7] : [0.36, 0.62];
      for (const frac of fracs) {
        const ry = yRoot + ic.len * frac;
        const rw = ic.hw * (1 - frac * 0.7);
        ctx.beginPath();
        ctx.moveTo(ic.x - rw + ic.bend * frac * frac, ry);
        ctx.quadraticCurveTo(
          ic.x + ic.bend * frac * frac,
          ry + ic.hw * 0.22,
          ic.x + rw + ic.bend * frac * frac,
          ry - ic.hw * 0.06,
        );
        ctx.stroke();
      }
    }
  }
}

function drawIcicleSparkles(
  ctx: CanvasRenderingContext2D,
  merged: readonly IcicleItem[],
  sparkle: number,
  seconds: number,
): void {
  if (sparkle <= 0) return;
  for (let i = 0; i < merged.length; i++) {
    const ic = merged[i];
    if (!ic) continue;
    const wave =
      0.5 + 0.5 * Math.sin(seconds * (1.8 + ic.phase * 2.2) + i * 1.17 + ic.phase * 6.28);
    if (wave <= ICICLE_SPARKLE_THRESHOLD) continue;
    const alpha = Math.min(0.9, (wave - ICICLE_SPARKLE_THRESHOLD) * 10 * (0.35 + sparkle * 0.65));
    const gy = ic.y + ic.botH + ic.len * (0.18 + ic.phase * 0.58);
    const gx = ic.x - ic.hw * 0.22 + ic.bend * (0.18 + ic.phase * 0.58);
    const sr = Math.min(5.5, Math.max(2, ic.hw * 0.82)) * (0.55 + sparkle * 0.45);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(gx - sr, gy);
    ctx.lineTo(gx + sr, gy);
    ctx.moveTo(gx, gy - sr);
    ctx.lineTo(gx, gy + sr);
    ctx.stroke();
    ctx.restore();
  }
}

function paintIciclePatch(
  ctx: CanvasRenderingContext2D,
  topPts: readonly Point2D[],
  botPts: readonly Point2D[],
  merged: readonly IcicleItem[],
  rimBaseH: number,
  pal: IciclePalette,
): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of topPts) if (y < minY) minY = y;
  for (const [, y] of botPts) if (y > maxY) maxY = y;

  const grad = ctx.createLinearGradient(0, minY, 0, Math.max(minY + 4, maxY));
  grad.addColorStop(0, pal.frostCol);
  grad.addColorStop(0.18, pal.midCol);
  grad.addColorStop(0.75, pal.baseHex);
  grad.addColorStop(1, pal.tipCol);

  ctx.save();
  ctx.globalAlpha = ICICLE_FILL_ALPHA;
  ctx.shadowColor = "rgba(16, 40, 72, 0.24)";
  ctx.shadowBlur = Math.max(2.5, rimBaseH * 0.55);
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = grad;
  traceUnifiedIciclePath(ctx, topPts, botPts);
  ctx.fill();
  ctx.restore();

  ctx.save();
  traceUnifiedIciclePath(ctx, topPts, botPts);
  ctx.clip();
  ctx.globalAlpha = 0.72;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = Math.max(1.2, rimBaseH * 0.26);
  const t0 = topPts[0];
  if (t0) {
    ctx.beginPath();
    ctx.moveTo(t0[0], t0[1] + 1);
    for (let i = 1; i < topPts.length; i++) {
      const tp = topPts[i];
      if (tp) ctx.lineTo(tp[0], tp[1] + 1);
    }

    ctx.stroke();
  }

  drawIcicleFacets(ctx, merged, pal.deepCol);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = 0.26;
  ctx.strokeStyle = pal.deepCol;
  ctx.lineWidth = 0.85;
  traceUnifiedIciclePath(ctx, topPts, botPts);
  ctx.stroke();
  ctx.restore();
}

export function drawIcicles(
  rc: RenderContext,
  layer: DecorEffect,
  pts: readonly Point2D[],
  seed: number,
): void {
  const key = `icicles|${layer.id}|${seed}|${pointsKey(pts)}|${layer.size ?? ""}|${layer.itemCount ?? ""}|${layer.fullness ?? ""}|${layer.jitter ?? ""}|${layer.sparkle ?? ""}|${paletteOf(layer, "#c8ecff")[0] ?? ""}`;
  rc.cache.effects.draw(rc, key, (plan) => {
    if (!hasLocalStyle(layer)) return prepareIcicles(plan, layer, pts, seed);
    const total = curveLength(pts);
    for (const run of joinedRuns(pts, layer)) {
      prepareIcicles(plan, { ...layer, ...run.patch }, run.points, seed, total, run);
    }
  });
}

function prepareIcicles(
  plan: EffectPlan,
  layer: EffectParams,
  pts: readonly Point2D[],
  seed: number,
  referenceLength?: number,
  run?: JoinedRun,
) {
  const totalLen = curveLength(pts);
  if (totalLen < 6) return;

  const count = Math.round(num(layer.itemCount, 28, 4, 160));
  const maxLen = num(layer.size, 48, 10, 220);
  const thick = num(layer.fullness, 100, 40, 180) / 100;
  const jitter = num(layer.jitter, 55, 0, 100) / 100;
  const sparkle = num(layer.sparkle, 30, 0, 100) / 100;
  const baseHex = paletteOf(layer, "#c8ecff")[0] ?? "#c8ecff";
  const rgb = hexToRgb(baseHex, [200, 236, 255]);
  const pal: IciclePalette = {
    baseHex,
    frostCol: mixRgb(rgb, [255, 255, 255], 0.68),
    midCol: mixRgb(rgb, [226, 246, 255], 0.22),
    deepCol: mixRgb(rgb, [54, 114, 174], 0.52),
    tipCol: mixRgb(rgb, [255, 255, 255], 0.82),
  };

  const patches = splitIciclePatches(pts, totalLen);
  if (!patches.length) return;

  const rimBaseH = Math.max(3, Math.min(13, maxLen * 0.13) * (0.65 + 0.35 * thick));
  const rimOff = noise(3, seed) * 70;
  const clusterOff = noise(11, seed) * 50;

  patches.forEach((rawPatch, pIdx) => {
    const first = rawPatch[0];
    const last = rawPatch[rawPatch.length - 1];
    if (!first || !last) return;
    const patch = last.x < first.x ? rawPatch.slice().reverse() : rawPatch;
    const { pLen, rimAt } = buildIcicleRimSampler(patch, rimBaseH, rimOff, seed, run);
    if (pLen < 6) return;

    const pCount =
      layer.itemCount === 1
        ? 1
        : Math.max(2, Math.round((count * pLen) / (referenceLength ?? totalLen)));
    const merged = buildMergedIcicles(
      pIdx,
      pLen,
      pCount,
      maxLen,
      thick,
      jitter,
      clusterOff,
      seed,
      rimAt,
    );
    const { topPts, botPts } = buildIcicleContour(pLen, merged, rimAt);
    if (topPts.length < 2 || botPts.length < 2) return;
    plan.base([...topPts, ...botPts], Math.max(12, rimBaseH * 2), (ctx) =>
      paintIciclePatch(ctx, topPts, botPts, merged, rimBaseH, pal),
    );
    if (sparkle > 0)
      plan.frame(({ ctx, seconds }) => drawIcicleSparkles(ctx, merged, sparkle, seconds));
  });
}
