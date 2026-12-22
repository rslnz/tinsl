import { pointFootprint } from "../shared/geometry/point-shape.js";
import {
  CONTOUR_LIGHT_SPACING,
  contourSections,
  type DecorEffect,
  type DecorTrack,
  type PathPoint,
  smoothPolyline,
} from "../shared/index.js";
import { drawCap } from "./decor/cap.js";
import { drawIcicles } from "./decor/icicles.js";
import { drawTinsel } from "./decor/tinsel.js";
import { drawLighting } from "./lighting.js";
import { drawGarland, drawZonedLights } from "./lights/lights.js";
import { hash, num, type RenderContext, type SmoothCurve } from "./math.js";
import { drawNeon } from "./neon.js";
import { drawTextures } from "./textures.js";

export function drawModifiers(
  rc: RenderContext,
  track: DecorTrack,
  pl: number,
  pt: number,
  iw: number,
  ih: number,
): void {
  const pts = trackCurve(track, pl, pt, iw, ih);
  if (!pts.length) return;

  const { ctx } = rc;
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  for (const [index, effect] of track.effects.entries()) {
    if (effect.visible === false) continue;
    ctx.save();
    const path = pts.length === 1 && pts[0] ? pointFootprint(effect, pts[0]) : pts;
    if (effect.type === "textures" && effect.textures) {
      const masks = effect.textures.cutouts?.map((c) => ({
        ...c,
        points: c.points.map(([x, y]): [number, number] => [pl + x * iw, pt + y * ih]),
      }));
      drawTextures(rc, effect.textures, path, masks);
    } else if (effect.type === "neon" && effect.neon)
      drawNeon(rc, effect.neon, path, !!track.closed, effect.id, `${index}:${track.id}`);
    else drawLayer(rc, effect, path, ih, !!track.closed);
    ctx.restore();
  }

  ctx.restore();
}

function drawLayer(
  rc: RenderContext,
  effect: DecorEffect,
  pts: SmoothCurve,
  ih: number,
  closed: boolean,
) {
  if (effect.type === "lighting") drawLighting(rc, effect, pts, closed);
  else drawEffect(rc, effect, pts, ih);
}

function drawEffect(rc: RenderContext, effect: DecorEffect, pts: SmoothCurve, height: number) {
  rc.ctx.globalAlpha = 1;
  const seed = hash(`${effect.id || ""}:${effect.seed || 0}`);

  if (effect.type === "tinsel" || (effect.type === "garland" && effect.kind === "tinsel"))
    drawTinsel(rc, effect, pts, seed);
  else if (effect.type === "cap") drawCap(rc, effect, pts, seed);
  else if (effect.type === "icicles") drawIcicles(rc, effect, pts, seed);
  else if (effect.type === "garland") {
    const count = effect.itemCount ?? 0;
    const slots = Number.isInteger(count) && count > 0 ? Math.min(400, count) : 0;
    drawGarland(rc, effect, pts, effect.kind === "fringe", seed, slots, height);
  }
}

function trackCurve(
  track: DecorTrack,
  pl: number,
  pt: number,
  iw: number,
  ih: number,
): SmoothCurve {
  if (!track.points?.length) return [];

  const pts: PathPoint[] = track.points.map(([nx, ny, sh]) =>
    sh ? [pl + nx * iw, pt + ny * ih, sh] : [pl + nx * iw, pt + ny * ih],
  );

  if (track.smooth && pts.length >= 3) {
    const curved: SmoothCurve = smoothPolyline(pts, !!track.closed);
    curved._smooth = true;
    return curved;
  }

  const out: SmoothCurve = pts.map(([x, y]) => [x, y]);
  const first = out[0];

  if (track.closed && out.length >= 3 && first) out.push(first);

  return out;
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
