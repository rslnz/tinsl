import { add, type Curves, cubic, diff, handles, scale } from "./bezier.js";
import { circleGeometry } from "./circle.js";
import type { Corners } from "./corners.js";
import type { Point2D } from "./widget-schema.js";

export type StyleRange = [number, number];

function arc(a: Point2D, b: Point2D, c: Point2D, amount: number): Point2D[] {
  const incoming = Math.hypot(a[0] - b[0], a[1] - b[1]);
  const outgoing = Math.hypot(c[0] - b[0], c[1] - b[1]);
  const cut = (Math.min(incoming, outgoing) * amount) / 200;
  if (cut < 1e-7) return [b];

  const ux = (a[0] - b[0]) / incoming,
    uy = (a[1] - b[1]) / incoming;
  const vx = (c[0] - b[0]) / outgoing,
    vy = (c[1] - b[1]) / outgoing;
  const dot = ux * vx + uy * vy;
  if (Math.abs(dot) > 0.99999) return [b];

  const x = b[0] + ((ux + vx) * cut) / (1 + dot);
  const y = b[1] + ((uy + vy) * cut) / (1 + dot);
  const angle = Math.atan2(b[1] + uy * cut - y, b[0] + ux * cut - x);
  const sweep = -Math.sign(ux * vy - uy * vx) * (Math.PI - Math.acos(dot));
  const radius = cut * Math.tan(Math.acos(dot) / 2);

  return Array.from({ length: 17 }, (_, i) => {
    const t = angle + (sweep * i) / 16;
    return [x + radius * Math.cos(t), y + radius * Math.sin(t)];
  });
}

function coincident(a?: Point2D, b?: Point2D) {
  return a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6;
}

function appendVertex(points: Point2D[], next: Point2D) {
  if (!coincident(points.at(-1), next)) points.push(next);
}

function splitLoop(points: Point2D[], closed: boolean) {
  return !closed && points.length >= 4 && coincident(points[0], points.at(-1));
}

function roundedVertices(
  points: Point2D[],
  closed: boolean,
  amount: number,
  aspect: number,
  corners?: Corners,
) {
  const scaled: Point2D[] = points.map(([x, y]) => [x * aspect, y]);
  const start = closed ? scaled.at(-1) : undefined;
  const end = closed ? scaled[0] : undefined;
  return scaled.map((corner, i) => {
    const a = scaled[i - 1] ?? start;
    const c = scaled[i + 1] ?? end;
    const samples = a && c ? arc(a, corner, c, corners?.[i] ?? amount) : [corner];
    return samples.map(([x, y]): Point2D => [x / aspect, y]);
  });
}

export function contourGeometry(
  points: Point2D[],
  closed: boolean,
  amount: number,
  aspect: number,
  corners?: Corners,
  curves?: Curves,
): { points: Point2D[]; indices: number[] } {
  if (!curves && ((!amount && !corners) || points.length < 3)) {
    const count = points.length - Number(!closed);
    return { points, indices: Array.from({ length: count }, (_, i) => i) };
  }

  if (!curves && splitLoop(points, closed)) {
    const loop = contourGeometry(points.slice(0, -1), true, amount, aspect, corners, curves);
    return { points: [...loop.points, ...loop.points.slice(0, 1)], indices: loop.indices };
  }

  const circle = closed && curves ? circleGeometry(points, curves, aspect) : undefined;
  return circle ?? sampleContour(points, closed, amount, aspect, corners, curves);
}

export function roundedPath(...args: Parameters<typeof contourGeometry>): Point2D[] {
  return contourGeometry(...args).points;
}

export function measurePath(points: Point2D[], closed: boolean, aspect: number) {
  const path = closed && points[0] ? [...points, points[0]] : points;
  let total = 0;
  const lengths = path.map(([x, y], i) => {
    const previous = path[i - 1];
    if (previous) total += Math.hypot((x - previous[0]) * aspect, y - previous[1]);
    return total;
  });
  const stops = lengths.map((n) => n / (total || 1));

  function at(t: number): Point2D {
    const i = stops.findIndex((n) => n >= t);
    const end = path[i],
      start = path[i - 1];
    if (!end || !start) return end ?? path.at(-1) ?? [0, 0];
    const from = stops[i - 1] ?? 0;
    const ratio = (t - from) / ((stops[i] ?? 1) - from || 1);
    return [start[0] + (end[0] - start[0]) * ratio, start[1] + (end[1] - start[1]) * ratio];
  }

  function nearest([x, y]: Point2D) {
    let best = Infinity,
      value = 0;
    for (const [i, [px, py]] of path.entries()) {
      const prev = path[i - 1];
      if (!prev) continue;
      const dx = (px - prev[0]) * aspect,
        dy = py - prev[1];
      const ax = (x - prev[0]) * aspect,
        ay = y - prev[1];
      const t = Math.min(1, Math.max(0, (ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(ax - t * dx, ay - t * dy);
      if (d >= best) continue;
      best = d;
      const start = stops[i - 1] ?? 0;
      value = start + ((stops[i] ?? 1) - start) * t;
    }

    return value;
  }

  return { stops, at, nearest, total };
}

export function inRange([a, b]: StyleRange, t: number) {
  return a <= b ? t >= a && t <= b : t >= a || t <= b;
}

export function splitRanges(
  points: Point2D[],
  closed: boolean,
  aspect: number,
  ranges: StyleRange[],
  boundaries: number[] = [],
) {
  const { stops, at } = measurePath(points, closed, aspect);
  const cuts = Array.from(new Set([...stops, ...ranges.flat(), ...boundaries])).sort(
    (a, b) => a - b,
  );
  const indices = cuts.slice(1).map((end, i) => {
    const mid = ((cuts[i] ?? 0) + end) / 2;
    return ranges.findIndex((range) => inRange(range, mid));
  });

  return { points: (closed ? cuts.slice(0, -1) : cuts).map(at), indices };
}

function sampleContour(
  points: Point2D[],
  closed: boolean,
  amount: number,
  aspect: number,
  corners?: Corners,
  curves?: Curves,
) {
  const result: Point2D[] = [];
  const indices: number[] = [];
  const radii = { ...corners };
  for (const key of Object.keys(curves ?? {})) radii[Number(key)] = 0;
  const arcs = roundedVertices(points, closed, amount, aspect, radii);
  const edges = curves ? curveEdges(points, closed, curves, arcs, aspect) : [];

  for (const [i, samples] of arcs.entries()) {
    // Each edge owns the adjacent half of both rounded corners.
    const previous = (i + points.length - 1) % points.length;
    for (const [j, point] of samples.entries()) {
      appendVertex(result, point);
      indices[result.length - 1] = j < Math.floor(samples.length / 2) ? previous : i;
    }

    appendCurve(edges[i], i, result, indices);
  }

  if (closed && result.length > 2 && coincident(result[0], result.at(-1))) result.pop();
  indices.length = Math.max(0, result.length - Number(!closed));
  return { points: result, indices };
}

function appendCurve(edge: CurveEdge | undefined, i: number, result: Point2D[], indices: number[]) {
  if (!edge) return;
  for (let step = 1; step < 32; step++) {
    const t = step / 32;
    if (t <= edge.start || t >= edge.end) continue;
    appendVertex(result, edge.at(t));
    indices[result.length - 1] = i;
  }
}

function bezierEdge(a: Point2D, b: Point2D, left: Point2D, right: Point2D) {
  return {
    start: 0,
    end: 1,
    at: (t: number) => cubic(a, b, left, right, t),
    tangent(t: number) {
      const u = 1 - t;
      const first = scale(diff(left, a), u * u);
      const middle = scale(diff(right, left), 2 * u * t);
      return add(add(first, middle), scale(diff(b, right), t * t));
    },
  };
}

type CurveEdge = ReturnType<typeof bezierEdge>;

function trim(
  edge: CurveEdge | undefined,
  vertex: Point2D,
  neighbor: Point2D,
  cut: Point2D,
  aspect: number,
  incoming: boolean,
) {
  if (!edge) return { point: cut, control: add(cut, scale(diff(vertex, cut), 2 / 3)) };

  const distance = ([x, y]: Point2D) => Math.hypot((x - vertex[0]) * aspect, y - vertex[1]);
  const amount = Math.min(0.5, distance(cut) / distance(neighbor));
  const t = incoming ? 1 - amount : amount;
  if (incoming) edge.end = t;
  else edge.start = t;

  const point = edge.at(t);
  const dir = scale(edge.tangent(t), incoming ? 1 : -1);
  const speed = Math.hypot(dir[0] * aspect, dir[1]);
  const step = speed > 1e-7 ? Math.min(2 * amount, ((2 / 3) * distance(point)) / speed) : 0;
  const control = add(point, scale(dir, step));
  return { point, control };
}

function curveEdges(
  points: Point2D[],
  closed: boolean,
  curves: Curves,
  arcs: Point2D[][],
  aspect: number,
) {
  const edges = points.map((a, i) => {
    const j = (i + 1) % points.length;
    const b = points[j];
    if (!b || (!closed && !j)) return undefined;
    const pair = handles(a, b, curves[i], curves[j]);
    return pair && bezierEdge(a, b, pair.left, pair.right);
  });

  // Trim the original curves, then join their tangents. Moving their endpoints alone
  // deforms the rest of the curve and can turn it back on itself.
  for (const [i, samples] of arcs.entries()) {
    const prev = (i + points.length - 1) % points.length;
    if (samples.length < 2 || (!edges[prev] && !edges[i])) continue;

    const vertex = points[i],
      a = points[prev],
      b = points[(i + 1) % points.length];
    const start = samples[0],
      end = samples.at(-1);
    if (!vertex || !a || !b || !start || !end) continue;
    const from = trim(edges[prev], vertex, a, start, aspect, true);
    const to = trim(edges[i], vertex, b, end, aspect, false);
    arcs[i] = samples.map((_, j) =>
      cubic(from.point, to.point, from.control, to.control, j / (samples.length - 1)),
    );
  }

  return edges;
}
