import {
  CONTOUR_LIGHT_SPACING,
  contourSections,
  curveLength,
  type DecorEffect,
  type DecorTrack,
  lightSectionParams,
  type PathPoint,
  type Point2D,
  smoothPolyline,
} from "../shared/index.js";
import { drawCap } from "./decor-cap.js";
import { drawIcicles } from "./decor-icicles.js";
import { drawGarland, drawZonedLights } from "./decor-lights.js";
import { drawTinsel } from "./decor-tinsel.js";
import { hash, num, type PickStates, type RenderContext, type SmoothCurve } from "./math.js";

function capAllowedSides(corners: readonly Point2D[], edges: number): number {
  let mask = 0;

  for (let i = 0; i < 4; i++) {
    if (!(edges & (1 << i))) continue;

    const a = corners[i];
    const b = corners[(i + 1) % 4];

    if (a && b && Math.abs(b[0] - a[0]) > 1) mask |= 1 << i;
  }

  return mask;
}

function drawEffectRun(
  rc: RenderContext,
  eff: DecorEffect,
  pts: SmoothCurve,
  seed: number,
  itemOffset: number,
  forcedSlots: number,
  refH: number,
  pickStates: PickStates,
): number {
  rc.ctx.globalAlpha = 1;

  if (eff.type === "garland") {
    if (eff.kind === "tinsel") {
      drawTinsel(rc, eff, pts, seed);
      return 0;
    }

    return drawGarland(
      rc,
      eff,
      pts,
      eff.kind === "fringe",
      seed,
      itemOffset,
      forcedSlots,
      refH,
      pickStates,
    );
  }

  if (eff.type === "fringe") {
    return drawGarland(rc, eff, pts, true, seed, itemOffset, forcedSlots, refH, pickStates);
  }

  if (eff.type === "tinsel") drawTinsel(rc, eff, pts, seed);
  else if (eff.type === "cap") drawCap(rc, eff, pts, seed);
  else if (eff.type === "icicles") drawIcicles(rc, eff, pts, seed);

  return 0;
}

export function drawModifiers(
  rc: RenderContext,
  effects: readonly DecorEffect[] | undefined,
  runFactory: (eff: DecorEffect) => SmoothCurve[],
  refH: number,
  sharedStates: PickStates | null = null,
  startOffset = 0,
): number {
  const { ctx } = rc;
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  let itemOffset = startOffset;

  for (const eff of effects ?? []) {
    if (eff.visible === false) continue;

    const seed = hash(`${eff.id || ""}:${eff.seed || 0}`);
    const runs = runFactory(eff).filter((pts) => pts.length >= 2);
    const runLens = runs.map((pts) => curveLength(pts));
    const totalRunLen = runLens.reduce((a, b) => a + b, 0) || 1;
    const totalCount =
      Number.isInteger(eff.itemCount) && (eff.itemCount ?? 0) >= 1
        ? Math.min(400, eff.itemCount as number)
        : 0;
    itemOffset = startOffset;
    const pickStates: PickStates = sharedStates ?? { color: { prev: -1 }, pool: { prev: -1 } };

    runs.forEach((pts, rIdx) => {
      const forcedSlots =
        totalCount > 0
          ? runs.length === 1
            ? totalCount
            : Math.max(1, Math.round((totalCount * (runLens[rIdx] ?? 0)) / totalRunLen))
          : 0;

      itemOffset += drawEffectRun(rc, eff, pts, seed, itemOffset, forcedSlots, refH, pickStates);
    });
  }

  ctx.restore();
  return itemOffset;
}

function buildPathRuns(
  track: DecorTrack,
  pl: number,
  pt: number,
  iw: number,
  ih: number,
): SmoothCurve[] {
  const pts: PathPoint[] = (track.points ?? []).map(([nx, ny, sh]) =>
    sh ? [pl + nx * iw, pt + ny * ih, sh] : [pl + nx * iw, pt + ny * ih],
  );

  if (track.smooth && pts.length >= 3) {
    const curved: SmoothCurve = smoothPolyline(pts, !!track.closed);
    curved._smooth = true;
    return [curved];
  }

  const out: SmoothCurve = pts.map(([x, y]) => [x, y]);
  const first = out[0];

  if (track.closed && out.length >= 3 && first) out.push(first);

  return [out];
}

function buildBarRun(
  angleDeg: number,
  pl: number,
  pt: number,
  iw: number,
  ih: number,
): SmoothCurve[] {
  const angle = (num(angleDeg, 0, -60, 60) * Math.PI) / 180;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const maxHalfX = Math.max(10, iw / 2) / Math.max(0.1, Math.abs(cosA));
  const maxHalfY = Math.abs(sinA) > 0.001 ? Math.max(10, ih / 2) / Math.abs(sinA) : Infinity;
  const half = Math.min(maxHalfX, maxHalfY);
  const dx = cosA * half;
  const dy = sinA * half;
  const cx = pl + iw / 2;
  const cy = Math.min(pt + ih / 2, pt + 12 + Math.abs(dy));

  return [
    [
      [cx - dx, cy - dy],
      [cx + dx, cy + dy],
    ],
  ];
}

export function buildTrackRuns(
  track: DecorTrack,
  effType: string,
  pl: number,
  pt: number,
  iw: number,
  ih: number,
  defaultCorners: readonly Point2D[],
): SmoothCurve[] {
  const kind = track.kind || track.attach || "edges";

  if (kind === "path" && track.points && track.points.length >= 2) {
    return buildPathRuns(track, pl, pt, iw, ih);
  }

  if (kind === "bar") {
    return buildBarRun(track.angle ?? 0, pl, pt, iw, ih);
  }

  const c: readonly Point2D[] =
    Array.isArray(track.corners) && track.corners.length === 4
      ? track.corners.map(([nx, ny]) => [pl + nx * iw, pt + ny * ih] as Point2D)
      : defaultCorners;

  const edges = Number.isInteger(track.edges)
    ? (track.edges as number)
    : effType === "cap"
      ? 1
      : 15;
  const allowed = effType === "cap" ? capAllowedSides(c, edges) : edges;
  const out: SmoothCurve[] = [];

  for (let i = 0; i < 4; i++) {
    const a = c[i];
    const b = c[(i + 1) % 4];

    if (allowed & (1 << i) && a && b) out.push([a, b]);
  }

  return out;
}

function drawEdgesTrackWithOverrides(
  rc: RenderContext,
  track: DecorTrack,
  eff: DecorEffect,
  corners: readonly Point2D[],
  ih: number,
): void {
  const ovs = eff.sideOverrides ?? {};
  const edges = Number.isInteger(track.edges)
    ? (track.edges as number)
    : eff.type === "cap"
      ? 1
      : 15;
  const allowed = eff.type === "cap" ? capAllowedSides(corners, edges) : edges;
  const activeSides = [0, 1, 2, 3].filter(
    (i) => Boolean(allowed & (1 << i)) && ovs[String(i)]?.visible !== false,
  );

  const sideLens = activeSides.map((i) => {
    const a = corners[i];
    const b = corners[(i + 1) % 4];

    return a && b ? curveLength([a, b]) : 0;
  });
  const totalLen = sideLens.reduce((a, b) => a + b, 0) || 1;
  const sharedStates: PickStates = { color: { prev: -1 }, pool: { prev: -1 } };
  let itemOffset = 0;

  activeSides.forEach((sideIdx, idx) => {
    const ov = ovs[String(sideIdx)];
    const merged: DecorEffect = ov ? { ...eff, ...lightSectionParams(eff, ov) } : { ...eff };

    if (
      !(ov && Number.isInteger(ov.itemCount)) &&
      Number.isInteger(eff.itemCount) &&
      (eff.itemCount ?? 0) >= 1 &&
      activeSides.length > 1
    ) {
      merged.itemCount = Math.max(
        1,
        Math.round(((eff.itemCount as number) * (sideLens[idx] ?? 0)) / totalLen),
      );
    }

    const a = corners[sideIdx];
    const b = corners[(sideIdx + 1) % 4];

    if (a && b)
      itemOffset = drawModifiers(rc, [merged], () => [[a, b]], ih, sharedStates, itemOffset);
  });
}

function drawSplitGarland(
  rc: RenderContext,
  effect: DecorEffect,
  corners: readonly Point2D[],
  edges: number,
  refH: number,
): void {
  const first = corners[0];
  if (!first) return;

  const sides = corners.map((_, index) => {
    const override = effect.sideOverrides?.[index];
    return { override, shown: Boolean(edges & (1 << index)) && override?.visible !== false };
  });

  const count =
    Number.isInteger(effect.itemCount) && (effect.itemCount ?? 0) > 0
      ? Math.min(400, effect.itemCount ?? 0)
      : 0;

  rc.ctx.save();
  rc.ctx.globalAlpha = 1;
  rc.ctx.lineJoin = "round";
  rc.ctx.lineCap = "round";

  drawGarland(
    rc,
    effect,
    [...corners, first],
    effect.kind === "fringe",
    hash(`${effect.id || ""}:${effect.seed || 0}`),
    0,
    count,
    refH,
    null,
    sides,
  );

  rc.ctx.restore();
}

export function drawEdgesTrack(
  rc: RenderContext,
  track: DecorTrack,
  pl: number,
  pt: number,
  iw: number,
  ih: number,
  defaultCorners: readonly Point2D[],
): void {
  const c: readonly Point2D[] =
    Array.isArray(track.corners) && track.corners.length === 4
      ? track.corners.map(([nx, ny]) => [pl + nx * iw, pt + ny * ih] as Point2D)
      : defaultCorners;

  for (const eff of track.effects ?? []) {
    if (eff.visible === false) continue;

    if (track.keepPerimeterLayout && eff.type === "garland" && eff.kind !== "tinsel") {
      drawSplitGarland(rc, eff, c, track.edges ?? 15, ih);
    } else if (eff.sideOverrides && Object.keys(eff.sideOverrides).length) {
      drawEdgesTrackWithOverrides(rc, track, eff, c, ih);
    } else {
      drawModifiers(
        rc,
        [eff],
        (e) => buildTrackRuns(track, e.type, pl, pt, iw, ih, defaultCorners),
        ih,
      );
    }
  }
}

export function drawContourLights(
  rc: RenderContext,
  track: DecorTrack,
  pl: number,
  pt: number,
  iw: number,
  ih: number,
): void {
  const effect = track.effects[0];
  if (!effect || effect.visible === false) return;

  const verts: PathPoint[] = (track.points ?? []).map(([x, y, sharp]) =>
    sharp === undefined ? [pl + x * iw, pt + y * ih] : [pl + x * iw, pt + y * ih, sharp],
  );
  const closed = !!track.closed;

  const runs = contourSections(verts, closed, !!track.smooth);
  const spacing = CONTOUR_LIGHT_SPACING;

  const styled = {
    ...effect,
    spacing: num(effect.spacing, spacing.initial, spacing.min, spacing.max),
  };

  rc.ctx.save();
  rc.ctx.globalAlpha = 1;
  rc.ctx.lineJoin = "round";
  rc.ctx.lineCap = "round";

  drawZonedLights(rc, styled, runs, closed, hash(String(effect.seed ?? 0)), ih);
  rc.ctx.restore();
}
