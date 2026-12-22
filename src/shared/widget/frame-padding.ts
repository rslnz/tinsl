import { catenaryMaxY, contourSections, trackPath } from "../geometry/geometry.js";
import { beamBounds, projectBeam } from "../geometry/lighting-geometry.js";
import { cornerAngles, strips } from "../geometry/lighting-strips.js";
import { pointFootprint } from "../geometry/point-shape.js";
import { contourRuns, hasLocalStyle, tinselPath } from "../zones/contour-runs.js";
import { segmentEffect } from "../zones/dividers.js";
import { zoneGeometry } from "../zones/geometry.js";
import {
  lightMountLength,
  lightSectionParams,
  resolveLightMounting,
  sectionLightMounting,
  strandDirection,
} from "./light-mounting.js";
import { neonReach } from "./neon.js";
import type {
  DecorEffect,
  DecorTrack,
  EffectParams,
  FramePads,
  LightMounting,
  PathPoint,
  Point2D,
} from "./schema.js";

interface Reach {
  top: number;
  bot: number;
  side: number;
  sag: number;
}

function resolveEffectSag(
  eff: DecorEffect | (DecorEffect & EffectParams),
  isFringe: boolean,
  isTinsel: boolean,
): number {
  if (eff.type === "cap") return 0;
  if (Number.isFinite(eff.sag)) return eff.sag as number;

  return isFringe || isTinsel ? 0 : 18;
}

function mountReach(
  eff: EffectParams,
  mounting: LightMounting,
  bh: number,
  sz: number,
  glow: number,
  sag: number,
): Reach {
  const bulbGlow = Math.ceil(glow + 8);
  const length = lightMountLength(eff, mounting, sz, bh);
  const reach = Math.ceil(length + sz + bulbGlow);

  return strandDirection(eff) === "up"
    ? { top: reach, bot: bulbGlow + sz, side: bulbGlow + sz, sag }
    : { top: bulbGlow + sz, bot: reach, side: bulbGlow + sz, sag };
}

function effectReach(eff: DecorEffect | (DecorEffect & EffectParams), bh: number): Reach {
  if (eff.type === "textures") return uniformReach(0);
  if (eff.type === "neon" && eff.neon) return uniformReach(neonReach(eff.neon));
  return decorReach(eff, bh);
}

function uniformReach(reach: number): Reach {
  return { top: reach, bot: reach, side: reach, sag: 0 };
}

function decorReach(eff: DecorEffect, bh: number): Reach {
  const isTinsel = eff.type === "tinsel" || (eff.type === "garland" && eff.kind === "tinsel");

  const mounting = isTinsel ? "wire" : resolveLightMounting(eff);
  const isFringe = mounting !== "wire";

  const sag = resolveEffectSag(eff, isFringe, isTinsel);
  const sz = eff.size ?? 18;
  const glow = ((eff.glow ?? 70) / 160) * sz;

  if (isFringe) return mountReach(eff, mounting, bh, sz, glow, sag);

  if (isTinsel) {
    const reach = Math.ceil(sz * 0.85 + 6);
    return { top: reach, bot: reach, side: reach, sag };
  }

  if (eff.type === "garland") {
    if (eff.bulbOrientation && eff.bulbOrientation !== "down") {
      const reach = Math.ceil(sz * 1.1 + glow * 1.1 + 4);
      return { top: reach, bot: reach, side: reach, sag };
    }

    return {
      top: Math.ceil(sz * 0.35 + glow * 1.1 + 4),
      bot: Math.ceil(sz * 1.1 + glow * 1.1 + 4),
      side: Math.ceil(sz * 0.65 + glow * 1.1 + 4),
      sag,
    };
  }

  if (eff.type === "cap") {
    return {
      top: Math.ceil(sz * 1.45 + 6),
      bot: Math.ceil(sz * 1.8 * ((eff.overhang ?? 35) / 100) + 6),
      side: Math.ceil(sz * 0.65 + 6),
      sag,
    };
  }

  const thickness = Math.min(1.8, Math.max(0.4, (eff.fullness ?? 100) / 100));
  const rim = Math.max(3, Math.min(13, sz * 0.13) * (0.65 + 0.35 * thickness));
  return { top: Math.ceil(rim + 4), bot: Math.ceil(sz * 1.15 + 6), side: 8, sag };
}

// Rotating a point on a pixel boundary can add a tiny floating-point remainder.
function padPixels(value: number) {
  return Math.max(0, Math.ceil(value - 1e-7));
}

function expandLightingPads(
  pads: FramePads,
  track: DecorTrack,
  effect: DecorEffect,
  width: number,
  height: number,
): void {
  const light = effect.lighting;
  if (!light) return;

  const points: Point2D[] = (track.points ?? []).map(([x, y]) => [x * width, y * height]);
  if (points.length === 1 && points[0]) {
    if (!light.intensity) return;
    const [x, y] = points[0];
    const radius = light.distance;
    pads[0] = Math.max(pads[0], padPixels(radius - y));
    pads[1] = Math.max(pads[1], padPixels(x + radius - width));
    pads[2] = Math.max(pads[2], padPixels(y + radius - height));
    pads[3] = Math.max(pads[3], padPixels(radius - x));
    return;
  }

  const closed = !!track.closed && points.length >= 3;
  const parts = strips(effect, light, points, closed);
  expandStrips(pads, parts, closed, width, height);
}

function expandStrips(
  pads: FramePads,
  parts: ReturnType<typeof strips>,
  closed: boolean,
  width: number,
  height: number,
) {
  for (const [index, part] of parts.entries()) {
    if (!part.light.intensity) continue;
    const next = parts[index + 1] ?? (closed ? parts[0] : undefined);
    if (next) expandCorner(pads, part, next, width, height);
    const margin = part.closed && part.light.side !== "inside" ? part.light.distance : 0;
    const polygon = part.closed
      ? part.points
      : beamBounds(projectBeam(part.points, part.left, part.light));
    for (const [x, y] of polygon) {
      pads[0] = Math.max(pads[0], padPixels(margin - y));
      pads[1] = Math.max(pads[1], padPixels(x + margin - width));
      pads[2] = Math.max(pads[2], padPixels(y + margin - height));
      pads[3] = Math.max(pads[3], padPixels(margin - x));
    }
  }
}

function expandPadsForRun(
  pads: FramePads,
  eff: DecorEffect | (DecorEffect & EffectParams),
  pts: readonly Point2D[],
  bw: number,
  bh: number,
  reach = effectReach(eff, bh),
): void {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;

  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
  }

  const maxY = catenaryMaxY(pts, reach.sag, eff.spansCount, eff.interval ?? 260);

  pads[0] = Math.max(pads[0], padPixels(reach.top - minY));
  pads[1] = Math.max(pads[1], padPixels(maxX + reach.side - bw));
  pads[2] = Math.max(pads[2], padPixels(maxY + reach.bot - bh));
  pads[3] = Math.max(pads[3], padPixels(reach.side - minX));
}

function evalContourPads(
  pads: FramePads,
  track: DecorTrack,
  effect: DecorEffect,
  bw: number,
  bh: number,
) {
  const points: PathPoint[] = (track.points ?? []).map(([x, y, sharp]) =>
    sharp === undefined ? [x * bw, y * bh] : [x * bw, y * bh, sharp],
  );

  const curves = contourSections(points, !!track.closed, !!track.smooth);
  const { parts } = zoneGeometry(curves, effect);
  parts.forEach(({ curve: run, local: override }) => {
    if (override?.visible === false) return;
    const applied = override
      ? {
          ...effect,
          ...lightSectionParams(effect, override),
          mounting: sectionLightMounting(resolveLightMounting(effect), override),
        }
      : effect;

    expandPadsForRun(pads, { ...applied, sag: 0 }, run, bw, bh);
  });
}

function evalTrackEffectPads(
  pads: FramePads,
  track: DecorTrack,
  eff: DecorEffect,
  bw: number,
  bh: number,
): void {
  if (eff.lighting) {
    expandLightingPads(pads, track, eff, bw, bh);
    return;
  }

  const point = track.points?.[0];
  if (!point) return;
  if (track.points?.length === 1) {
    const pts = pointFootprint(eff, [point[0] * bw, point[1] * bh]);
    expandPadsForRun(pads, eff, pts, bw, bh);
    return;
  }

  if (track.editableContour) {
    evalContourPads(pads, track, eff, bw, bh);
    return;
  }

  const { points: pts, smooth } = trackPath(track, bw, bh);

  if (!hasLocalStyle(eff)) {
    expandPadsForRun(pads, eff, pts, bw, bh);
    return;
  }

  expandSectionPads(pads, eff, pts, bw, bh, smooth);
}

function expandSectionPads(
  pads: FramePads,
  eff: DecorEffect,
  pts: Point2D[],
  bw: number,
  bh: number,
  smooth: boolean,
) {
  const tinsel = eff.type === "tinsel" || eff.kind === "tinsel";
  const runs = tinsel ? tinselPath(pts, eff, smooth).runs : contourRuns(pts, eff);
  for (const { points, patch } of runs ?? []) {
    const local = segmentEffect(eff, patch);
    const reach = local.neon
      ? uniformReach(neonReach(local.neon, eff.neon))
      : effectReach(local, bh);
    if (tinsel) reach.sag = 0;
    expandPadsForRun(pads, local, points, bw, bh, reach);
  }
}

function evalTrackPads(pads: FramePads, track: DecorTrack, bw: number, bh: number): void {
  for (const eff of track.effects ?? []) {
    if (eff.visible === false) continue;

    evalTrackEffectPads(pads, track, eff, bw, bh);
  }
}

export function autoFramePads(
  widget: { tracks: readonly DecorTrack[] },
  baseW: number,
  baseH: number,
): FramePads {
  const bw = Math.max(1, Math.round(baseW || 640));
  const bh = Math.max(1, Math.round(baseH || 480));

  const pads: FramePads = [0, 0, 0, 0];

  for (const track of widget.tracks ?? []) {
    if (track.visible !== false) {
      evalTrackPads(pads, track, bw, bh);
    }
  }

  return pads;
}

// Match the outer polygon sampled by paintSector, including uneven distances.
function expandSector(
  pads: FramePads,
  sector: NonNullable<ReturnType<typeof cornerAngles>>,
  a: number,
  b: number,
  width: number,
  height: number,
) {
  for (let i = 0; i <= 24; i++) {
    const t = i / 24,
      angle = sector.rotation + sector.turn * t * sector.arc;
    const r = a * (1 - t) + b * t;
    const x = sector.x + r * Math.cos(angle),
      y = sector.y + r * Math.sin(angle);
    pads[0] = Math.max(pads[0], padPixels(-y));
    pads[1] = Math.max(pads[1], padPixels(x - width));
    pads[2] = Math.max(pads[2], padPixels(y - height));
    pads[3] = Math.max(pads[3], padPixels(-x));
  }
}

function expandCorner(
  pads: FramePads,
  part: ReturnType<typeof strips>[number],
  next: typeof part,
  width: number,
  height: number,
) {
  if (
    next === part ||
    !next.light.intensity ||
    next.left !== part.left ||
    part.light.spread < 0 ||
    next.light.spread < 0
  )
    return;
  const sector = cornerAngles(part, next, part.left);
  if (sector) expandSector(pads, sector, part.light.distance, next.light.distance, width, height);
}
