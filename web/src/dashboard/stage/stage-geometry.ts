import { type DecorTrack, type PathPoint, type Point2D, smoothPolyline } from "@tinsl/shared";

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

export const LINK_DISTANCE_NORM = 0.006;
export const MIN_MIDPOINT_SEGMENT_PX = 30;

const AXIS_SNAP_TARGETS = [0, 0.25, 0.5, 0.75, 1] as const;
const VERTEX_SNAP_PX = 11;
const AXIS_SNAP_PX = 8;

function roundNorm(value: number): number {
  return Number(Math.max(0, Math.min(1, value)).toFixed(4));
}

export function findLinkedVertices(
  tracks: readonly DecorTrack[],
  sourceTrackId: string,
  sourceIndex: number,
): VertexRef[] {
  const sourceTrack = tracks.find((t) => t.id === sourceTrackId);
  const pt = sourceTrack?.points?.[sourceIndex];
  if (!pt) return [{ trackId: sourceTrackId, index: sourceIndex }];

  const [sx, sy] = pt;
  const linked: VertexRef[] = [];

  for (const track of tracks) {
    if (track.visible === false || track.kind !== "path" || !track.points) continue;
    for (let i = 0; i < track.points.length; i++) {
      const candidate = track.points[i];
      if (!candidate) continue;
      if (Math.hypot(candidate[0] - sx, candidate[1] - sy) <= LINK_DISTANCE_NORM) {
        linked.push({ trackId: track.id, index: i });
      }
    }
  }

  return linked.length > 0 ? linked : [{ trackId: sourceTrackId, index: sourceIndex }];
}

export function isVertexLinked(
  tracks: readonly DecorTrack[],
  sourceTrackId: string,
  sourceIndex: number,
): boolean {
  const sourceTrack = tracks.find((t) => t.id === sourceTrackId);
  const pt = sourceTrack?.points?.[sourceIndex];
  if (!pt) return false;

  const [sx, sy] = pt;
  for (const track of tracks) {
    if (track.visible === false || track.kind !== "path" || track.id === sourceTrackId) continue;
    for (const candidate of track.points ?? []) {
      if (Math.hypot(candidate[0] - sx, candidate[1] - sy) <= LINK_DISTANCE_NORM) {
        return true;
      }
    }
  }
  return false;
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
): { value: number; guide: number | null } {
  let best = val;
  let bestDist = thresholdNorm;
  let guide: number | null = null;

  for (const target of AXIS_SNAP_TARGETS) {
    const dist = Math.abs(val - target);
    if (dist < bestDist) {
      bestDist = dist;
      best = target;
      guide = target;
    }
  }
  for (const target of extraTargets) {
    const dist = Math.abs(val - target);
    if (dist < bestDist) {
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
  );
  const sy = snapAxis(
    cy,
    AXIS_SNAP_PX / Math.max(1, frameH),
    others.map((p) => p[1]),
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
    sh ? [nx * frameW, ny * frameH, 1] : [nx * frameW, ny * frameH],
  );
  if (smooth && scaled.length >= 3) {
    return smoothPolyline(scaled, closed);
  }
  return scaled.map(([x, y]) => [x, y]);
}

function catmullRomMidpoint(p0: Point2D, p1: Point2D, p2: Point2D, p3: Point2D): Point2D {
  // Centripetal-like Catmull-Rom evaluation at t = 0.5
  return [
    0.5625 * (p1[0] + p2[0]) - 0.0625 * (p0[0] + p3[0]),
    0.5625 * (p1[1] + p2[1]) - 0.0625 * (p0[1] + p3[1]),
  ];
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
    const p1: Point2D = [a[0], a[1]];
    const p2: Point2D = [b[0], b[1]];
    const prevIdx = closed ? (segIdx - 1 + n) % n : Math.max(0, segIdx - 1);
    const nextIdx = closed ? (segIdx + 2) % n : Math.min(n - 1, segIdx + 2);
    const p0Raw = a[2] ? p1 : (pts[prevIdx] ?? p1);
    const p3Raw = b[2] ? p2 : (pts[nextIdx] ?? p2);
    const [nx, ny] = catmullRomMidpoint([p0Raw[0], p0Raw[1]], p1, p2, [p3Raw[0], p3Raw[1]]);
    const rnx = roundNorm(nx);
    const rny = roundNorm(ny);
    return { x: rnx * frameW, y: rny * frameH, nx: rnx, ny: rny, segLenPx };
  }

  const nx = roundNorm((a[0] + b[0]) / 2);
  const ny = roundNorm((a[1] + b[1]) / 2);
  return { x: nx * frameW, y: ny * frameH, nx, ny, segLenPx };
}
