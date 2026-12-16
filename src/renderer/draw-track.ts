import {
  CONTOUR_LIGHT_SPACING,
  contourSections,
  curveLength,
  type DecorEffect,
  type DecorTrack,
  type PathPoint,
  smoothPolyline,
} from "../shared/index.js";
import { drawCap } from "./decor/cap.js";
import { drawIcicles } from "./decor/icicles.js";
import { drawTinsel } from "./decor/tinsel.js";
import { drawGarland, drawZonedLights } from "./lights/lights.js";
import { hash, num, type PickStates, type RenderContext, type SmoothCurve } from "./math.js";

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

export function buildTrackRuns(
  track: DecorTrack,
  pl: number,
  pt: number,
  iw: number,
  ih: number,
): SmoothCurve[] {
  if (!track.points || track.points.length < 2) return [];

  const pts: PathPoint[] = track.points.map(([nx, ny, sh]) =>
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
