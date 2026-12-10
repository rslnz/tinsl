import {
  type DecorTrack,
  evaluateSmoothSegment,
  type PathPoint,
  type Point2D,
  smoothPolyline,
} from "../../shared/index.js";

export interface SelectedVertex {
  trackId: string;
  index: number;
}

export interface VertexRef {
  trackId: string;
  index: number;
}

export interface SnapResult {
  x: number;
  y: number;
  guideX: number | null;
  guideY: number | null;
}

export interface SegmentMidpoint {
  x: number;
  y: number;
  nx: number;
  ny: number;
  segLenPx: number;
}

export interface GroupBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

export interface MoveGroupSnapshot {
  tracks: Map<string, PathPoint[]>;
  bounds: GroupBounds;
  vertexBounds: GroupBounds;
}

export const MIN_MIDPOINT_SEGMENT_PX = 30;

const AXIS_SNAP_TARGETS = [0, 0.25, 0.5, 0.75, 1] as const;
const MOVE_SNAP_TARGETS = [0, 0.5, 1] as const;
const VERTEX_SNAP_PX = 11;
const AXIS_SNAP_PX = 8;
const MOVE_SNAP_PX = 6;
const MIN_BOX_NORM = 0.02;

function roundNorm(value: number): number {
  return Number(Math.max(0, Math.min(1, value)).toFixed(4));
}

function computePointsBounds(
  pointsList: Iterable<readonly (readonly number[])[]>,
): GroupBounds | null {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pts of pointsList) {
    for (const pt of pts) {
      const x = pt[0] ?? 0;
      const y = pt[1] ?? 0;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }

  return Number.isFinite(minX) ? { minX, maxX, minY, maxY } : null;
}

export function computeTracksBounds(
  tracks: readonly DecorTrack[],
  frameW: number,
  frameH: number,
): GroupBounds | null {
  const lists: Point2D[][] = [];
  const invW = 1 / Math.max(1, frameW);
  const invH = 1 / Math.max(1, frameH);
  for (const track of tracks) {
    if (track.visible === false || track.kind !== "path" || !track.points?.length) continue;
    const guidePts = buildPathGuidePoints(
      track.points,
      Boolean(track.closed),
      Boolean(track.smooth),
      frameW,
      frameH,
    );
    lists.push(guidePts.map(([px, py]) => [px * invW, py * invH]));
  }

  return computePointsBounds(lists);
}

export function buildMoveGroupSnapshot(
  tracks: readonly DecorTrack[],
  trackIds: readonly string[],
  frameW: number,
  frameH: number,
): MoveGroupSnapshot | null {
  const idSet = new Set(trackIds);
  const map = new Map<string, PathPoint[]>();
  const matched: DecorTrack[] = [];

  for (const track of tracks) {
    if (!idSet.has(track.id) || track.kind !== "path" || !track.points?.length) continue;
    matched.push(track);
    map.set(
      track.id,
      track.points.map((p) => [...p] as PathPoint),
    );
  }

  const vertexBounds = computePointsBounds(map.values());
  const bounds = computeTracksBounds(matched, frameW, frameH) ?? vertexBounds;
  if (!bounds || !vertexBounds || map.size === 0) return null;
  return { tracks: map, bounds, vertexBounds };
}

export interface AxisSnapLock {
  base: number;
  target: number;
}

export interface MoveSnapResult {
  dx: number;
  dy: number;
  guideX: number | null;
  guideY: number | null;
  lockX: AxisSnapLock | null;
  lockY: AxisSnapLock | null;
}

function snapBoxAxis(
  minVal: number,
  maxVal: number,
  delta: number,
  thresholdNorm: number,
  prevLock: AxisSnapLock | null,
): { delta: number; guide: number | null; lock: AxisSnapLock | null } {
  // Full-span elements cannot translate along this axis
  if (maxVal - minVal >= 1 - 1e-4) return { delta: 0, guide: null, lock: null };

  // Keep the active snap lock until the pointer actually leaves its threshold
  if (prevLock && Math.abs(prevLock.base + delta - prevLock.target) < thresholdNorm) {
    return {
      delta: prevLock.target - prevLock.base,
      guide: prevLock.target,
      lock: prevLock,
    };
  }

  const candidates = [minVal, (minVal + maxVal) / 2, maxVal];
  let bestDelta = delta;
  let bestDist = thresholdNorm;
  let guide: number | null = null;
  let lock: AxisSnapLock | null = null;

  for (const base of candidates) {
    const moved = base + delta;
    for (const target of MOVE_SNAP_TARGETS) {
      const dist = Math.abs(moved - target);
      if (dist + 1e-6 < bestDist) {
        bestDist = dist;
        bestDelta = target - base;
        guide = target;
        lock = { base, target };
      }
    }
  }

  return { delta: bestDelta, guide, lock };
}

export function snapMoveDelta(
  snapshot: MoveGroupSnapshot,
  rawDx: number,
  rawDy: number,
  frameW: number,
  frameH: number,
  bypass: boolean,
  prevLockX: AxisSnapLock | null = null,
  prevLockY: AxisSnapLock | null = null,
): MoveSnapResult {
  const { minX, maxX, minY, maxY } = snapshot.vertexBounds;
  const clampedDx = Math.max(-minX, Math.min(1 - maxX, rawDx));
  const clampedDy = Math.max(-minY, Math.min(1 - maxY, rawDy));
  if (bypass) {
    return { dx: clampedDx, dy: clampedDy, guideX: null, guideY: null, lockX: null, lockY: null };
  }

  const sx = snapBoxAxis(
    snapshot.bounds.minX,
    snapshot.bounds.maxX,
    clampedDx,
    MOVE_SNAP_PX / Math.max(1, frameW),
    prevLockX,
  );
  const sy = snapBoxAxis(
    snapshot.bounds.minY,
    snapshot.bounds.maxY,
    clampedDy,
    MOVE_SNAP_PX / Math.max(1, frameH),
    prevLockY,
  );
  const dx = Math.max(-minX, Math.min(1 - maxX, sx.delta));
  const dy = Math.max(-minY, Math.min(1 - maxY, sy.delta));
  const validX = Math.abs(dx - sx.delta) < 1e-4;
  const validY = Math.abs(dy - sy.delta) < 1e-4;
  return {
    dx,
    dy,
    guideX: validX ? sx.guide : null,
    guideY: validY ? sy.guide : null,
    lockX: validX ? sx.lock : null,
    lockY: validY ? sy.lock : null,
  };
}

function clipInterval(p: number, q: number, bounds: [number, number]): boolean {
  if (Math.abs(p) < 1e-9) return q >= 0;
  const r = q / p;
  if (p < 0) {
    if (r > bounds[1]) return false;
    bounds[0] = Math.max(bounds[0], r);
    return true;
  }

  if (r < bounds[0]) return false;
  bounds[1] = Math.min(bounds[1], r);
  return true;
}

function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rect: GroupBounds,
): boolean {
  const bounds: [number, number] = [0, 1];
  const dx = x2 - x1;
  const dy = y2 - y1;
  return (
    clipInterval(-dx, x1 - rect.minX, bounds) &&
    clipInterval(dx, rect.maxX - x1, bounds) &&
    clipInterval(-dy, y1 - rect.minY, bounds) &&
    clipInterval(dy, rect.maxY - y1, bounds) &&
    bounds[0] <= bounds[1]
  );
}

export function findTracksInRect(
  tracks: readonly DecorTrack[],
  rect: GroupBounds,
  frameW: number,
  frameH: number,
): string[] {
  const invW = 1 / Math.max(1, frameW);
  const invH = 1 / Math.max(1, frameH);
  const matched: string[] = [];

  for (const track of tracks) {
    if (
      track.visible === false ||
      track.kind !== "path" ||
      !track.points ||
      track.points.length < 2
    ) {
      continue;
    }

    const pts = buildPathGuidePoints(
      track.points,
      Boolean(track.closed),
      Boolean(track.smooth),
      frameW,
      frameH,
    );
    let hit = false;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (!a || !b) continue;
      if (segmentIntersectsRect(a[0] * invW, a[1] * invH, b[0] * invW, b[1] * invH, rect)) {
        hit = true;
        break;
      }
    }

    if (hit) matched.push(track.id);
  }

  return matched;
}

export function translateMoveGroup(
  snapshot: MoveGroupSnapshot,
  dx: number,
  dy: number,
): Array<{ trackId: string; points: PathPoint[] }> {
  const { minX, maxX, minY, maxY } = snapshot.vertexBounds;
  const cdx = Math.max(-minX, Math.min(1 - maxX, dx));
  const cdy = Math.max(-minY, Math.min(1 - maxY, dy));

  const out: Array<{ trackId: string; points: PathPoint[] }> = [];
  for (const [trackId, pts] of snapshot.tracks) {
    out.push({
      trackId,
      points: pts.map((pt) => {
        const nx = roundNorm(pt[0] + cdx);
        const ny = roundNorm(pt[1] + cdy);
        return pt[2] ? [nx, ny, pt[2]] : [nx, ny];
      }),
    });
  }

  return out;
}

function clampSignedEdge(pos: number, anchor: number, defaultSign: 1 | -1): number {
  const clamped = Math.max(0, Math.min(1, pos));
  const delta = clamped - anchor;
  if (Math.abs(delta) >= MIN_BOX_NORM) return clamped;
  const sign = Math.abs(delta) > 1e-5 ? Math.sign(delta) : defaultSign;
  return Math.max(0, Math.min(1, anchor + sign * MIN_BOX_NORM));
}

function clampAspectBox(
  bounds: GroupBounds,
  handle: ResizeHandle,
  rawX: number,
  rawY: number,
): GroupBounds {
  const spanX = bounds.maxX - bounds.minX;
  const spanY = bounds.maxY - bounds.minY;
  const isWest = handle.includes("w");
  const isNorth = handle.includes("n");
  const anchorX = isWest ? bounds.maxX : bounds.minX;
  const anchorY = isNorth ? bounds.maxY : bounds.minY;
  const dirX = isWest ? -1 : 1;
  const dirY = isNorth ? -1 : 1;

  const cx = Math.max(0, Math.min(1, rawX));
  const cy = Math.max(0, Math.min(1, rawY));
  const reqScaleX = ((cx - anchorX) * dirX) / Math.max(1e-4, spanX);
  const reqScaleY = ((cy - anchorY) * dirY) / Math.max(1e-4, spanY);
  const signX = reqScaleX < 0 ? -1 : 1;
  const signY = reqScaleY < 0 ? -1 : 1;
  const maxScaleX = (dirX * signX < 0 ? anchorX : 1 - anchorX) / spanX;
  const maxScaleY = (dirY * signY < 0 ? anchorY : 1 - anchorY) / spanY;
  const minScale = Math.max(MIN_BOX_NORM / spanX, MIN_BOX_NORM / spanY);
  const absScale = Math.max(
    minScale,
    Math.min(maxScaleX, maxScaleY, Math.max(Math.abs(reqScaleX), Math.abs(reqScaleY))),
  );

  const nextW = spanX * absScale * signX;
  const nextH = spanY * absScale * signY;
  return {
    minX: isWest ? anchorX - nextW : anchorX,
    maxX: isWest ? anchorX : anchorX + nextW,
    minY: isNorth ? anchorY - nextH : anchorY,
    maxY: isNorth ? anchorY : anchorY + nextH,
  };
}

function computeNextResizeBox(
  bounds: GroupBounds,
  handle: ResizeHandle,
  rawX: number,
  rawY: number,
  keepAspect: boolean,
): GroupBounds {
  const isCorner = handle.length === 2;
  const hasArea = bounds.maxX - bounds.minX > 0.001 && bounds.maxY - bounds.minY > 0.001;
  if (keepAspect && isCorner && hasArea) {
    return clampAspectBox(bounds, handle, rawX, rawY);
  }

  let { minX, maxX, minY, maxY } = bounds;
  if (handle.includes("w")) minX = clampSignedEdge(rawX, maxX, -1);
  if (handle.includes("e")) maxX = clampSignedEdge(rawX, minX, 1);
  if (handle.includes("n")) minY = clampSignedEdge(rawY, maxY, -1);
  if (handle.includes("s")) maxY = clampSignedEdge(rawY, minY, 1);

  return { minX, maxX, minY, maxY };
}

export function rotateMoveGroup(
  snapshot: MoveGroupSnapshot,
  deltaRad: number,
  frameW: number,
  frameH: number,
): Array<{ trackId: string; points: PathPoint[] }> {
  const w = Math.max(1, frameW);
  const h = Math.max(1, frameH);
  const cx = ((snapshot.bounds.minX + snapshot.bounds.maxX) / 2) * w;
  const cy = ((snapshot.bounds.minY + snapshot.bounds.maxY) / 2) * h;
  const cos = Math.cos(deltaRad);
  const sin = Math.sin(deltaRad);

  const rotated: Array<{ trackId: string; pts: PathPoint[] }> = [];
  let rMinX = Infinity;
  let rMaxX = -Infinity;
  let rMinY = Infinity;
  let rMaxY = -Infinity;

  for (const [trackId, pts] of snapshot.tracks) {
    const nextPts: PathPoint[] = pts.map((pt) => {
      const dx = pt[0] * w - cx;
      const dy = pt[1] * h - cy;
      const rx = cx + dx * cos - dy * sin;
      const ry = cy + dx * sin + dy * cos;
      rMinX = Math.min(rMinX, rx);
      rMaxX = Math.max(rMaxX, rx);
      rMinY = Math.min(rMinY, ry);
      rMaxY = Math.max(rMaxY, ry);
      return pt[2] ? [rx, ry, pt[2]] : [rx, ry];
    });
    rotated.push({ trackId, pts: nextPts });
  }

  if (!Number.isFinite(rMinX)) return [];

  const rW = rMaxX - rMinX;
  const rH = rMaxY - rMinY;
  const fitScale = Math.min(1, rW > 1e-4 ? w / rW : 1, rH > 1e-4 ? h / rH : 1);
  const sMinX = cx + (rMinX - cx) * fitScale;
  const sMaxX = cx + (rMaxX - cx) * fitScale;
  const sMinY = cy + (rMinY - cy) * fitScale;
  const sMaxY = cy + (rMaxY - cy) * fitScale;
  const shiftX = sMinX < 0 ? -sMinX : sMaxX > w ? w - sMaxX : 0;
  const shiftY = sMinY < 0 ? -sMinY : sMaxY > h ? h - sMaxY : 0;

  return rotated.map(({ trackId, pts }) => ({
    trackId,
    points: pts.map((pt) => {
      const nx = roundNorm((cx + (pt[0] - cx) * fitScale + shiftX) / w);
      const ny = roundNorm((cy + (pt[1] - cy) * fitScale + shiftY) / h);
      return pt[2] ? [nx, ny, pt[2]] : [nx, ny];
    }),
  }));
}

export function scaleMoveGroup(
  snapshot: MoveGroupSnapshot,
  handle: ResizeHandle,
  rawX: number,
  rawY: number,
  _frameW: number,
  _frameH: number,
  keepAspect: boolean,
): Array<{ trackId: string; points: PathPoint[] }> {
  const old = snapshot.bounds;
  const next = computeNextResizeBox(old, handle, rawX, rawY, keepAspect);
  const oldW = old.maxX - old.minX;
  const oldH = old.maxY - old.minY;
  const nextW = next.maxX - next.minX;
  const nextH = next.maxY - next.minY;

  const out: Array<{ trackId: string; points: PathPoint[] }> = [];
  for (const [trackId, pts] of snapshot.tracks) {
    out.push({
      trackId,
      points: pts.map((pt) => {
        const nx = oldW > 1e-5 ? next.minX + ((pt[0] - old.minX) / oldW) * nextW : pt[0];
        const ny = oldH > 1e-5 ? next.minY + ((pt[1] - old.minY) / oldH) * nextH : pt[1];
        const rx = roundNorm(nx);
        const ry = roundNorm(ny);
        return pt[2] ? [rx, ry, pt[2]] : [rx, ry];
      }),
    });
  }

  return out;
}

function collectOtherVertices(
  tracks: readonly DecorTrack[],
  excluded: readonly VertexRef[],
): Point2D[] {
  const excludedSet = new Set(excluded.map((ref) => `${ref.trackId}:${ref.index}`));
  const out: Point2D[] = [];

  for (const track of tracks) {
    if (track.visible === false || track.kind !== "path" || !track.points) continue;
    for (let i = 0; i < track.points.length; i++) {
      if (excludedSet.has(`${track.id}:${i}`)) continue;
      const pt = track.points[i];
      if (pt) out.push([pt[0], pt[1]]);
    }
  }

  return out;
}

function snapAxis(
  val: number,
  thresholdNorm: number,
  extraTargets: readonly number[],
  prevGuide: number | null,
): { value: number; guide: number | null } {
  if (prevGuide !== null && Math.abs(val - prevGuide) < thresholdNorm) {
    return { value: roundNorm(prevGuide), guide: prevGuide };
  }

  let best = val;
  let bestDist = thresholdNorm;
  let guide: number | null = null;

  for (const target of AXIS_SNAP_TARGETS) {
    const dist = Math.abs(val - target);
    if (dist + 1e-6 < bestDist) {
      bestDist = dist;
      best = target;
      guide = target;
    }
  }

  for (const target of extraTargets) {
    const dist = Math.abs(val - target);
    if (dist + 1e-6 < bestDist) {
      bestDist = dist;
      best = target;
      guide = target;
    }
  }

  return { value: roundNorm(best), guide };
}

export function snapPathPoint(
  rawX: number,
  rawY: number,
  frameW: number,
  frameH: number,
  tracks: readonly DecorTrack[],
  excluded: readonly VertexRef[],
  bypass: boolean,
  prevGuideX: number | null = null,
  prevGuideY: number | null = null,
): SnapResult {
  const cx = Math.max(0, Math.min(1, rawX));
  const cy = Math.max(0, Math.min(1, rawY));
  if (bypass) {
    return { x: roundNorm(cx), y: roundNorm(cy), guideX: null, guideY: null };
  }

  const others = collectOtherVertices(tracks, excluded);
  let bestPt: Point2D | null = null;
  let bestDist = VERTEX_SNAP_PX;

  for (const pt of others) {
    const dist = Math.hypot((cx - pt[0]) * frameW, (cy - pt[1]) * frameH);
    if (dist < bestDist) {
      bestDist = dist;
      bestPt = pt;
    }
  }

  if (bestPt) {
    return {
      x: roundNorm(bestPt[0]),
      y: roundNorm(bestPt[1]),
      guideX: bestPt[0],
      guideY: bestPt[1],
    };
  }

  const sx = snapAxis(
    cx,
    AXIS_SNAP_PX / Math.max(1, frameW),
    others.map((p) => p[0]),
    prevGuideX,
  );
  const sy = snapAxis(
    cy,
    AXIS_SNAP_PX / Math.max(1, frameH),
    others.map((p) => p[1]),
    prevGuideY,
  );
  return { x: sx.value, y: sy.value, guideX: sx.guide, guideY: sy.guide };
}

export function buildPathGuidePoints(
  pts: readonly PathPoint[],
  closed: boolean,
  smooth: boolean,
  frameW: number,
  frameH: number,
): Point2D[] {
  const scaled: PathPoint[] = pts.map(([nx, ny, sh]) =>
    sh ? [nx * frameW, ny * frameH, sh] : [nx * frameW, ny * frameH],
  );
  if (smooth && scaled.length >= 3) {
    return smoothPolyline(scaled, closed);
  }

  return scaled.map(([x, y]) => [x, y]);
}

export function computeSegmentMidpoint(
  pts: readonly PathPoint[],
  segIdx: number,
  closed: boolean,
  smooth: boolean,
  frameW: number,
  frameH: number,
): SegmentMidpoint | null {
  const n = pts.length;
  const a = pts[segIdx];
  const b = pts[(segIdx + 1) % n];
  if (!a || !b) return null;

  const ax = a[0] * frameW;
  const ay = a[1] * frameH;
  const bx = b[0] * frameW;
  const by = b[1] * frameH;
  const segLenPx = Math.hypot(bx - ax, by - ay);

  if (smooth && n >= 3) {
    const scaled: PathPoint[] = pts.map(([px, py, sh]) =>
      sh ? [px * frameW, py * frameH, sh] : [px * frameW, py * frameH],
    );
    const [mx, my] = evaluateSmoothSegment(scaled, segIdx, closed, 0.5);
    const rnx = roundNorm(mx / Math.max(1, frameW));
    const rny = roundNorm(my / Math.max(1, frameH));
    return { x: rnx * frameW, y: rny * frameH, nx: rnx, ny: rny, segLenPx };
  }

  const nx = roundNorm((a[0] + b[0]) / 2);
  const ny = roundNorm((a[1] + b[1]) / 2);
  return { x: nx * frameW, y: ny * frameH, nx, ny, segLenPx };
}
