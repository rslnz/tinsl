import type { DecorTrack, PathPoint, Point2D } from "../widget/schema.js";

export function curveLength(points: readonly Point2D[]): number {
  let total = 0;

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];

    if (prev && curr) {
      total += Math.hypot(curr[0] - prev[0], curr[1] - prev[1]);
    }
  }

  return total;
}

export function distribute(
  points: readonly Point2D[],
  gap: number,
  offset: number,
  visit: (x: number, y: number, ux: number, uy: number, index: number) => void,
): void {
  let remaining = offset;
  let index = 0;

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    if (!prev || !curr) continue;

    const dx = curr[0] - prev[0];
    const dy = curr[1] - prev[1];
    const length = Math.hypot(dx, dy);
    if (length < 0.0001) continue;

    while (remaining < length && index < 12000) {
      const f = remaining / length;
      visit(prev[0] + dx * f, prev[1] + dy * f, dx / length, dy / length, index++);
      remaining += gap;
    }

    remaining -= length;

    if (index >= 12000) break;
  }
}

function solveCatenaryU(target: number, iterations: number): number {
  let lo = 0;
  let hi = 1;

  while (Math.sinh(hi) / hi < target && hi < 24) {
    hi *= 2;
  }

  for (let k = 0; k < iterations; k++) {
    const mid = (lo + hi) * 0.5;

    if (Math.sinh(mid) / mid < target) lo = mid;
    else hi = mid;
  }

  return (lo + hi) * 0.5;
}

function catenarySpan(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  wireLen: number,
  out: Point2D[],
): void {
  const dx = bx - ax;
  const dy = by - ay;
  const dist = Math.hypot(dx, dy);
  const absDx = Math.abs(dx);

  if (absDx < 1 || wireLen <= dist * 1.00002) {
    out.push([bx, by]);
    return;
  }

  const target = Math.sqrt(Math.max(0, wireLen * wireLen - dy * dy)) / absDx;

  if (!(target > 1.00001)) {
    out.push([bx, by]);
    return;
  }

  const u = solveCatenaryU(target, 16);
  const a = absDx / (2 * u);
  const x0 = absDx / 2 - a * Math.asinh(-dy / (2 * a * Math.sinh(u)));
  const c0 = Math.cosh(-x0 / a);

  const dir = dx >= 0 ? 1 : -1;
  const steps = Math.min(28, Math.max(10, Math.round(wireLen / 18)));

  for (let j = 1; j <= steps; j++) {
    const lx = (absDx * j) / steps;
    const ly = -a * (Math.cosh((lx - x0) / a) - c0);
    out.push([ax + dir * lx, ay + ly]);
  }
}

// Half of the cubic Bezier circle constant kappa = (4/3)*(sqrt(2) - 1)
// Yields an exact SVG/Figma circle (<0.02% error) and exact affine ellipses under non-uniform scaling
const BEZIER_TANGENT_K = (2 / 3) * (Math.SQRT2 - 1);

function vertexRoundness(pt: readonly number[]): number {
  return Math.max(0, Math.min(1, 1 - (pt[2] ?? 0)));
}

function resolveSegmentHandles(
  pts: readonly PathPoint[],
  i: number,
  closed: boolean,
): [Point2D, Point2D] {
  const n = pts.length;
  const p1 = pts[i] as PathPoint;
  const p2 = pts[(i + 1) % n] as PathPoint;

  const r1 = vertexRoundness(p1);
  const r2 = vertexRoundness(p2);

  let c1: Point2D = [p1[0], p1[1]];

  if (closed || i > 0) {
    const prev = pts[(i - 1 + n) % n] as PathPoint;
    const s = r1 * BEZIER_TANGENT_K;
    c1 = [p1[0] + s * (p2[0] - prev[0]), p1[1] + s * (p2[1] - prev[1])];
  } else if (n >= 3) {
    // Open start endpoint: reflect across p2 so a 3-point arch traces a true semicircle/half-ellipse
    const next = pts[2] as PathPoint;
    const s = r2 * BEZIER_TANGENT_K;
    c1 = [p1[0] + s * (2 * p2[0] - p1[0] - next[0]), p1[1] + s * (2 * p2[1] - p1[1] - next[1])];
  }

  let c2: Point2D = [p2[0], p2[1]];

  if (closed || i + 2 < n) {
    const next = pts[(i + 2) % n] as PathPoint;
    const s = r2 * BEZIER_TANGENT_K;
    c2 = [p2[0] - s * (next[0] - p1[0]), p2[1] - s * (next[1] - p1[1])];
  } else if (n >= 3) {
    // Open end endpoint: mirror of open start endpoint
    const prev = pts[i - 1] as PathPoint;
    const s = r1 * BEZIER_TANGENT_K;
    c2 = [p2[0] + s * (2 * p1[0] - p2[0] - prev[0]), p2[1] + s * (2 * p1[1] - p2[1] - prev[1])];
  }

  return [c1, c2];
}

function sampleCubicBezier(
  p1: readonly number[],
  c1: Point2D,
  c2: Point2D,
  p2: readonly number[],
  t: number,
): Point2D {
  const inv = 1 - t;
  const inv2 = inv * inv;
  const t2 = t * t;

  const b0 = inv2 * inv;
  const b1 = 3 * inv2 * t;
  const b2 = 3 * inv * t2;
  const b3 = t2 * t;

  return [
    b0 * (p1[0] ?? 0) + b1 * c1[0] + b2 * c2[0] + b3 * (p2[0] ?? 0),
    b0 * (p1[1] ?? 0) + b1 * c1[1] + b2 * c2[1] + b3 * (p2[1] ?? 0),
  ];
}

function smoothPolylineSections(pts: readonly PathPoint[], closed: boolean): Point2D[][] {
  const n = pts.length;

  if (n < 3) {
    return pts.length === 2 ? [pts.map(([x, y]) => [x, y])] : [];
  }

  const segCount = closed ? n : n - 1;
  const sections: Point2D[][] = [];

  for (let i = 0; i < segCount; i++) {
    const p1 = pts[i] as PathPoint;
    const p2 = pts[(i + 1) % n] as PathPoint;

    const out: Point2D[] = [[p1[0], p1[1]]];
    sections.push(out);

    if (vertexRoundness(p1) === 0 && vertexRoundness(p2) === 0) {
      out.push([p2[0], p2[1]]);
      continue;
    }

    const [c1, c2] = resolveSegmentHandles(pts, i, closed);
    const d = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(10, Math.min(40, Math.ceil(d / 10)));

    for (let k = 1; k <= steps; k++) {
      out.push(sampleCubicBezier(p1, c1, c2, p2, k / steps));
    }
  }

  return sections;
}

export function smoothPolyline(pts: readonly PathPoint[], closed: boolean): Point2D[] {
  if (pts.length < 3) return pts.map(([x, y]) => [x, y]);

  return smoothPolylineSections(pts, closed).flatMap((run, index) => (index ? run.slice(1) : run));
}

export function trackPath(track: DecorTrack, width: number, height: number, left = 0, top = 0) {
  const source = track.points ?? [];
  if (track.smooth && source.length >= 3) {
    const vertices = source.map(
      ([x, y, sharp]): PathPoint => [left + x * width, top + y * height, sharp ?? 0],
    );
    return { points: smoothPolyline(vertices, !!track.closed), smooth: true };
  }

  const points = source.map(([x, y]): Point2D => [left + x * width, top + y * height]);
  if (track.closed && points.length >= 3 && points[0]) points.push(points[0]);
  return { points, smooth: false };
}

export function contourSections(
  pts: readonly PathPoint[],
  closed: boolean,
  smooth: boolean,
): Point2D[][] {
  if (smooth) return smoothPolylineSections(pts, closed);
  if (pts.length < 2) return [];

  return pts.slice(0, closed ? pts.length : -1).map((a, index) => {
    const b = pts[(index + 1) % pts.length] ?? a;

    return [
      [a[0], a[1]],
      [b[0], b[1]],
    ];
  });
}

function resolveSpanCount(len: number, interval: number, spansCount?: number): number {
  if (Number.isInteger(spansCount) && (spansCount ?? 0) >= 1) {
    return Math.min(48, spansCount as number);
  }

  return Math.min(1024, Math.max(1, Math.round(len / Math.max(10, interval))));
}

function buildSmoothWire(
  points: readonly Point2D[],
  interval: number,
  s: number,
  spansCount?: number,
): Point2D[] {
  const first = points[0];

  if (!first || s <= 0.0005 || points.length < 2) {
    return points.map((p) => [p[0], p[1]]);
  }

  const totalLen = curveLength(points);

  if (totalLen < 0.0001) {
    return points.map((p) => [p[0], p[1]]);
  }

  const spans = resolveSpanCount(totalLen, interval, spansCount);
  const spanLen = totalLen / spans;
  const result: Point2D[] = [[first[0], first[1]]];
  let walked = 0;

  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as Point2D;
    const b = points[i] as Point2D;
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    walked += segLen;

    const u = (walked % spanLen) / spanLen;
    const horiz = segLen > 0.001 ? Math.abs(b[0] - a[0]) / segLen : 0;
    const droop = s * spanLen * 0.55 * 4 * u * (1 - u) * horiz;
    result.push([b[0], b[1] + droop]);
  }

  return result;
}

export function buildWire(
  points: readonly Point2D[],
  interval: number,
  sag: number,
  spansCount: number | undefined,
  smooth = false,
): Point2D[] {
  const s = Math.max(0, sag) / 100;
  const first = points[0];
  if (!first) return [];

  if (smooth) {
    return buildSmoothWire(points, interval, s, spansCount);
  }

  const result: Point2D[] = [[first[0], first[1]]];

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1] as Point2D;
    const curr = points[i] as Point2D;
    const dx = curr[0] - prev[0];
    const dy = curr[1] - prev[1];
    const len = Math.hypot(dx, dy);
    if (len < 0.0001) continue;

    const spans = resolveSpanCount(len, interval, spansCount);
    const sdx = dx / spans;
    const sdy = dy / spans;
    const slen = len / spans;
    const horiz = Math.abs(sdx) / slen;
    const wireLen = s > 0.0005 && horiz > 0.05 ? slen * (1 + (8 / 3) * s * s * horiz * horiz) : 0;

    for (let span = 0; span < spans; span++) {
      const ax = prev[0] + sdx * span;
      const ay = prev[1] + sdy * span;

      if (wireLen > 0) catenarySpan(ax, ay, ax + sdx, ay + sdy, wireLen, result);
      else result.push([ax + sdx, ay + sdy]);
    }
  }

  return result;
}

function segmentCatenaryDip(sdx: number, sdy: number, slen: number, s: number): number {
  const absDx = Math.abs(sdx);
  const horiz = absDx / slen;
  if (horiz <= 0.05) return 0;

  const wireLen = slen * (1 + (8 / 3) * s * s * horiz * horiz);
  const target = Math.sqrt(Math.max(0, wireLen * wireLen - sdy * sdy)) / absDx;
  if (!(target > 1.00001)) return 0;

  const u = solveCatenaryU(target, 14);
  const a = absDx / (2 * u);
  const x0 = absDx / 2 - a * Math.asinh(-sdy / (2 * a * Math.sinh(u)));
  const c0 = Math.cosh(-x0 / a);
  const lxBest = Math.max(0, Math.min(absDx, x0));

  return a * (c0 - Math.cosh((lxBest - x0) / a));
}

export function catenaryMaxY(
  pts: readonly Point2D[],
  sag: number,
  spansCount?: number,
  interval = 260,
): number {
  let maxY = pts.reduce((acc, [, y]) => Math.max(acc, y), -Infinity);
  const s = Math.max(0, sag) / 100;
  if (s <= 0.0005) return maxY;

  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1] as Point2D;
    const curr = pts[i] as Point2D;
    const dx = curr[0] - prev[0];
    const dy = curr[1] - prev[1];
    const len = Math.hypot(dx, dy);
    if (len < 0.0001) continue;

    const spans = resolveSpanCount(len, interval, spansCount);
    const sdy = dy / spans;
    const dip = segmentCatenaryDip(dx / spans, sdy, len / spans, s);

    for (let span = 0; span < spans; span++) {
      maxY = Math.max(maxY, prev[1] + sdy * span + dip);
    }
  }

  return maxY;
}
