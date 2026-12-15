import { catenaryMaxY, contourSections } from "./geometry.js";
import {
  lightMountLength,
  lightSectionParams,
  resolveLightMounting,
  sectionLightMounting,
  strandDirection,
} from "./light-mounting.js";
import type {
  DecorEffect,
  DecorTrack,
  DecorWidget,
  EffectParams,
  FramePads,
  LightMounting,
  PathPoint,
  Point2D,
} from "./widget-schema.js";
import { zoneGeometry } from "./zone-geometry.js";

interface Reach {
  top: number;
  bot: number;
  side: number;
  sag: number;
  isFringe: boolean;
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
    ? { top: reach, bot: bulbGlow + sz, side: bulbGlow + sz, sag, isFringe: true }
    : { top: bulbGlow + sz, bot: reach, side: bulbGlow + sz, sag, isFringe: true };
}

function effectReach(eff: DecorEffect | (DecorEffect & EffectParams), bh: number): Reach {
  const isTinsel = eff.type === "tinsel" || (eff.type === "garland" && eff.kind === "tinsel");

  const mounting = isTinsel
    ? "wire"
    : resolveLightMounting(eff, eff.type === "fringe" || eff.kind === "fringe");
  const isFringe = mounting !== "wire";

  const sag = resolveEffectSag(eff, isFringe, isTinsel);
  const sz = eff.size ?? 18;
  const glow = ((eff.glow ?? 70) / 160) * sz;

  if (isFringe) return mountReach(eff, mounting, bh, sz, glow, sag);

  if (isTinsel) {
    const reach = Math.ceil(sz * 0.85 + 6);
    return { top: reach, bot: reach, side: reach, sag, isFringe };
  }

  if (eff.type === "garland") {
    if (eff.bulbOrientation && eff.bulbOrientation !== "down") {
      const reach = Math.ceil(sz * 1.1 + glow * 1.1 + 4);
      return { top: reach, bot: reach, side: reach, sag, isFringe };
    }

    return {
      top: Math.ceil(sz * 0.35 + glow * 1.1 + 4),
      bot: Math.ceil(sz * 1.1 + glow * 1.1 + 4),
      side: Math.ceil(sz * 0.65 + glow * 1.1 + 4),
      sag,
      isFringe,
    };
  }

  if (eff.type === "cap") {
    return {
      top: Math.ceil(sz * 1.45 + 6),
      bot: Math.ceil(sz * 1.8 * ((eff.overhang ?? 35) / 100) + 6),
      side: Math.ceil(sz * 0.65 + 6),
      sag,
      isFringe,
    };
  }

  const thickness = Math.min(1.8, Math.max(0.4, (eff.fullness ?? 100) / 100));
  const rim = Math.max(3, Math.min(13, sz * 0.13) * (0.65 + 0.35 * thickness));
  return { top: Math.ceil(rim + 4), bot: Math.ceil(sz * 1.15 + 6), side: 8, sag, isFringe };
}

// Rotating a point on a pixel boundary can add a tiny floating-point remainder.
function padPixels(value: number) {
  return Math.max(0, Math.ceil(value - 1e-7));
}

function expandPadsForRun(
  pads: FramePads,
  eff: DecorEffect | (DecorEffect & EffectParams),
  pts: readonly Point2D[],
  bw: number,
  bh: number,
  allowVerticalFringe = false,
): void {
  const reach = effectReach(eff, bh);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;

  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
  }

  const isVertical = pts.length === 2 && Math.abs((pts[1]?.[0] ?? 0) - (pts[0]?.[0] ?? 0)) < 1;
  const runBot =
    reach.isFringe && isVertical && !allowVerticalFringe && !eff.mounting
      ? Math.ceil(reach.top)
      : reach.bot;
  const maxY = catenaryMaxY(pts, reach.sag, eff.spansCount, eff.interval ?? 260);

  pads[0] = Math.max(pads[0], padPixels(reach.top - minY));
  pads[1] = Math.max(pads[1], padPixels(maxX + reach.side - bw));
  pads[2] = Math.max(pads[2], padPixels(maxY + runBot - bh));
  pads[3] = Math.max(pads[3], padPixels(reach.side - minX));
}

function evalEdgesEffectPads(
  pads: FramePads,
  track: DecorTrack,
  eff: DecorEffect,
  bw: number,
  bh: number,
  defaultCorners: readonly Point2D[],
): void {
  const c: readonly Point2D[] =
    Array.isArray(track.corners) && track.corners.length === 4
      ? track.corners.map(([nx, ny]) => [nx * bw, ny * bh] as Point2D)
      : defaultCorners;
  const mask = Number.isInteger(track.edges) ? (track.edges as number) : 15;

  for (let i = 0; i < 4; i++) {
    if (!(mask & (1 << i))) continue;

    const a = c[i] as Point2D;
    const b = c[(i + 1) % 4] as Point2D;
    if (eff.type === "cap" && Math.abs(b[0] - a[0]) <= 1) continue;

    const ov = eff.sideOverrides?.[String(i)];
    if (ov?.visible === false) continue;

    expandPadsForRun(pads, ov ? { ...eff, ...lightSectionParams(eff, ov) } : eff, [a, b], bw, bh);
  }
}

function barTrackPoints(angleDeg: number, bw: number, bh: number): Point2D[] {
  const ang = (angleDeg * Math.PI) / 180;
  const cosA = Math.cos(ang);
  const sinA = Math.sin(ang);

  const half = Math.min(
    Math.max(10, bw / 2) / Math.max(0.1, Math.abs(cosA)),
    Math.abs(sinA) > 0.001 ? Math.max(10, bh / 2) / Math.abs(sinA) : Infinity,
  );

  const dx = cosA * half;
  const dy = sinA * half;
  const cx = bw / 2;
  const cy = Math.min(bh / 2, 12 + Math.abs(dy));

  return [
    [cx - dx, cy - dy],
    [cx + dx, cy + dy],
  ];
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

    expandPadsForRun(pads, { ...applied, sag: 0 }, run, bw, bh, true);
  });
}

function evalTrackEffectPads(
  pads: FramePads,
  track: DecorTrack,
  eff: DecorEffect,
  bw: number,
  bh: number,
  defaultCorners: readonly Point2D[],
): void {
  if (track.kind === "edges") {
    evalEdgesEffectPads(pads, track, eff, bw, bh, defaultCorners);
    return;
  }

  if (track.kind === "bar") {
    expandPadsForRun(pads, eff, barTrackPoints(track.angle ?? 0, bw, bh), bw, bh);
    return;
  }

  if (track.kind === "path" && (track.points?.length ?? 0) >= 2) {
    if (track.editableContour) {
      evalContourPads(pads, track, eff, bw, bh);
      return;
    }

    const pts: Point2D[] = (track.points ?? []).map(([nx, ny]) => [nx * bw, ny * bh]);

    if (track.closed && pts.length >= 3 && pts[0]) pts.push(pts[0]);

    const contourLights = track.editableContour && eff.type === "garland" && eff.kind !== "tinsel";
    expandPadsForRun(pads, eff, pts, bw, bh, contourLights);
  }
}

function evalTrackPads(
  pads: FramePads,
  track: DecorTrack,
  bw: number,
  bh: number,
  defaultCorners: readonly Point2D[],
): void {
  for (const eff of track.effects ?? []) {
    if (eff.visible === false) continue;

    evalTrackEffectPads(pads, track, eff, bw, bh, defaultCorners);
  }
}

export function autoFramePads(
  widget: Pick<DecorWidget, "tracks">,
  baseW: number,
  baseH: number,
): FramePads {
  const bw = Math.max(1, Math.round(baseW || 640));
  const bh = Math.max(1, Math.round(baseH || 480));

  const pads: FramePads = [0, 0, 0, 0];

  const corners: Point2D[] = [
    [0, 0],
    [bw, 0],
    [bw, bh],
    [0, bh],
  ];

  for (const track of widget.tracks ?? []) {
    if (track.visible !== false) {
      evalTrackPads(pads, track, bw, bh, corners);
    }
  }

  return pads;
}
