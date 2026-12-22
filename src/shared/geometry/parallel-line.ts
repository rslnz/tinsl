import type { Point2D } from "../widget/schema.js";

function normal(from: Point2D, to: Point2D): Point2D {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  return length < 0.001 ? [0, 0] : [(from[1] - to[1]) / length, (to[0] - from[0]) / length];
}

export function parallelLine(pts: Point2D[], amount: number, closed: boolean): Point2D[] {
  if (amount === 0) return pts;

  const last = pts.length - 1;
  return pts.map((point, i) => {
    const prev = i > 0 ? pts[i - 1] : closed ? pts[last - 1] : point;
    const next = i < last ? pts[i + 1] : closed ? pts[1] : point;
    const [ax, ay] = normal(prev ?? point, point);
    const [bx, by] = normal(point, next ?? point);
    const scale = amount / Math.max(0.75, 1 + ax * bx + ay * by);
    return [point[0] + (ax + bx) * scale, point[1] + (ay + by) * scale];
  });
}

// Use the same seam and neighbors for the painted tube and its editor guide.
export function parallelPath(points: readonly Point2D[], closed: boolean) {
  const curve: Point2D[] = [];
  const sourceEdges: number[] = [];
  for (const [index, point] of points.entries()) {
    const last = curve.at(-1);
    if (last && Math.hypot(point[0] - last[0], point[1] - last[1]) <= 0.001) continue;
    // Section indices refer to the original edges, including zero-length ones.
    if (last) sourceEdges.push(index - 1);
    curve.push(point);
  }

  const first = curve[0],
    last = curve.at(-1);
  if (closed && first && last && Math.hypot(first[0] - last[0], first[1] - last[1]) <= 0.001)
    curve.pop();
  const loop = closed && curve.length >= 3;
  if (loop && first) {
    if (sourceEdges.length < curve.length) sourceEdges.push(points.length - 1);
    curve.push(first);
  } else sourceEdges.length = Math.max(0, curve.length - 1);
  return { curve, loop, sourceEdges };
}
