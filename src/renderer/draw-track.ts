import { pointFootprint } from "../shared/geometry/point-shape.js";
import {
  CONTOUR_LIGHT_SPACING,
  contourSections,
  type DecorEffect,
  type DecorTrack,
  isLightsEffect,
  isTinselEffect,
  type OrnamentType,
  type PathPoint,
  trackPath,
} from "../shared/index.js";
import { drawCap } from "./decor/cap.js";
import { drawIcicles } from "./decor/icicles.js";
import { drawTinsel } from "./decor/tinsel.js";
import { drawLighting } from "./lighting.js";
import { drawGarland, drawZonedLights } from "./lights/lights.js";
import { hash, num } from "./math.js";
import { drawNeon } from "./neon.js";
import type { RenderContext, SmoothCurve } from "./render-cache.js";
import { drawTextures } from "./textures.js";

export function drawTrack(
  rc: RenderContext,
  track: DecorTrack,
  pl: number,
  pt: number,
  iw: number,
  ih: number,
): void {
  rc.cache.effects.track(track.id);
  const [first] = track.effects;
  if (
    track.editableContour &&
    track.kind === "path" &&
    track.effects.length === 1 &&
    first &&
    isLightsEffect(first)
  ) {
    drawContourLights(rc, track, pl, pt, iw, ih);
    return;
  }

  const pathData = trackPath(track, iw, ih, pl, pt);
  const pts: SmoothCurve = pathData.points;
  if (pathData.smooth) pts._smooth = true;
  if (!pts.length) return;

  const { ctx } = rc;
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  for (const [index, effect] of track.effects.entries()) {
    if (effect.visible === false) continue;

    ctx.save();
    const path = pts.length === 1 && pts[0] ? pointFootprint(effect, pts[0]) : pts;
    drawEffect(rc, effect, path, {
      closed: !!track.closed,
      slot: `${index}:${track.id}`,
      pl,
      pt,
      iw,
      ih,
    });

    ctx.restore();
  }

  ctx.restore();
}

function drawEffect(
  rc: RenderContext,
  effect: DecorEffect,
  pts: SmoothCurve,
  frame: { closed: boolean; slot: string; pl: number; pt: number; iw: number; ih: number },
) {
  switch (effect.type) {
    case "textures": {
      if (!effect.textures) return;

      const masks = effect.textures.cutouts?.map((c) => ({
        ...c,
        points: c.points.map(([x, y]): [number, number] => [
          frame.pl + x * frame.iw,
          frame.pt + y * frame.ih,
        ]),
      }));

      drawTextures(rc, effect.textures, pts, masks);
      return;
    }

    case "neon":
      drawNeon(rc, effect, pts, frame.closed, frame.slot);
      return;
    case "lighting":
      drawLighting(rc, effect, pts, frame.closed);
      return;
  }

  rc.ctx.globalAlpha = 1;
  const seed = hash(`${effect.id || ""}:${effect.seed || 0}`);

  const type = isTinselEffect(effect) ? "tinsel" : effect.type;
  ornamentDrawers[type](rc, effect, pts, seed, frame.ih);
}

const ornamentDrawers = {
  tinsel: drawTinsel,
  cap: drawCap,
  icicles: drawIcicles,
  garland(rc, effect, pts, seed, height) {
    const count = effect.itemCount ?? 0;
    const slots = Number.isInteger(count) && count > 0 ? Math.min(400, count) : 0;
    drawGarland(rc, effect, pts, seed, slots, height);
  },
} satisfies Record<
  OrnamentType,
  (rc: RenderContext, effect: DecorEffect, pts: SmoothCurve, seed: number, height: number) => void
>;

function drawContourLights(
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
