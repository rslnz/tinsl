import { add, type Curves, diff, ellipseHandle, scale } from "./bezier.js";
import type { Point2D as Point } from "./widget-schema.js";

function near(p: Point | undefined, q: Point) {
  return p && Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-7;
}

// Match only unedited ellipse handles. Four smooth points can also form an arbitrary path.
export function ellipseAxes(points: Point[], curves: Curves) {
  const [a, b, c, d] = points;
  if (points.length !== 4 || !a || !b || !c || !d || !near(add(a, c), add(b, d))) return;
  const center = scale(add(a, c), 0.5);
  const u = diff(a, center),
    v = diff(b, center);
  const tangents = [v, scale(u, -1), scale(v, -1), u];
  for (const [i, t] of tangents.entries()) {
    const h = curves[i];
    if (!near(h?.outgoing, scale(t, ellipseHandle)) || !near(h?.incoming, scale(t, -ellipseHandle)))
      return;
  }

  return { center, u, v };
}

function isRound(u: Point, v: Point, aspect: number) {
  const a = Math.hypot(u[0] * aspect, u[1]),
    b = Math.hypot(v[0] * aspect, v[1]);
  return (
    a > 1e-7 &&
    Math.abs(a - b) < 1e-7 &&
    Math.abs(u[0] * v[0] * aspect * aspect + u[1] * v[1]) < a * 1e-7
  );
}

export function legacyCircle(points: Point[], aspect: number) {
  const [a, b, c, d] = points;
  if (points.length !== 4 || !a || !b || !c || !d || !near(add(a, c), add(b, d))) return;
  if (!isRound(diff(a, b), diff(b, c), aspect)) return;
  const center = scale(add(a, c), 0.5);
  const nodes = [d, a, b, c].map((prev, i) => scale(add(prev, points[i] ?? prev), 0.5));
  const curves: Curves = {};
  for (const [i, node] of nodes.entries()) {
    const tangent = diff(nodes[(i + 1) % 4] ?? node, center);
    curves[i] = {
      smooth: true,
      incoming: scale(tangent, -ellipseHandle),
      outgoing: scale(tangent, ellipseHandle),
    };
  }

  return { points: nodes, curves };
}

export function circleGeometry(nodes: Point[], curves: Curves, aspect: number) {
  const axes = ellipseAxes(nodes, curves);
  if (!axes || !isRound(axes.u, axes.v, aspect)) return;
  const { center, u, v } = axes;
  const radius = Math.hypot(u[0] * aspect, u[1]);
  const start = Math.atan2(u[1], u[0] * aspect);
  const quarter = (Math.sign(u[0] * v[1] - u[1] * v[0]) * Math.PI) / 2;
  const points: Point[] = [],
    indices: number[] = [];
  // Keep the seam on the first node and include all four extrema for exact bounds.
  const offset = Math.ceil(start / quarter) - start / quarter;
  for (let i = 0; i < 4; i++) {
    const push = (t: number) => {
      const angle = start + (i + t) * quarter;
      points.push([
        center[0] + (radius * Math.cos(angle)) / aspect,
        center[1] + radius * Math.sin(angle),
      ]);
      indices.push(i);
    };

    for (let j = 0; j < 32; j++) {
      push(j / 32);
      if (offset > j / 32 + 1e-9 && offset < (j + 1) / 32 - 1e-9) push(offset);
    }
  }

  return { points, indices };
}
