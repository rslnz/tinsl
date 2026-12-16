import type { Point2D as Point } from "../widget/schema.js";

export interface Handles {
  incoming?: Point;
  outgoing?: Point;
  // Older projects stored the last disabled handle here.
  inactive?: Point;
  smooth?: boolean;
  linked?: boolean;
  tension?: number;
}
export type Curves = Record<number, Handles>;

export const add = ([x, y]: Point, [u, v]: Point): Point => [x + u, y + v];
export const diff = ([x, y]: Point, [u, v]: Point): Point => [x - u, y - v];
export const scale = ([x, y]: Point, k: number): Point => [x * k, y * k];
const half = (a: Point, b: Point) => scale(add(a, b), 0.5);

export function cubic(a: Point, b: Point, left: Point, right: Point, t: number): Point {
  const u = 1 - t;
  return add(
    add(scale(a, u * u * u), scale(b, t * t * t)),
    add(scale(left, 3 * u * u * t), scale(right, 3 * u * t * t)),
  );
}

export function smoothHandles(
  points: Point[],
  index: number,
  closed: boolean,
  tension: number,
): Handles | undefined {
  const clamped = Math.max(0, Math.min(100, tension));
  if (clamped <= 0) return;

  const p = points[index];
  const prev = points[index - 1] ?? (closed ? points.at(-1) : undefined);
  const next = points[index + 1] ?? (closed ? points[0] : undefined);
  if (!p || !prev || !next) return;

  const span = diff(next, prev);
  const spanLen = Math.hypot(span[0], span[1]);
  if (spanLen < 1e-6) return;

  const ux = span[0] / spanLen;
  const uy = span[1] / spanLen;
  const base = spanLen * (clamped / 100) * (ellipseHandle / 2);
  const inLen = Math.min(base, Math.hypot(p[0] - prev[0], p[1] - prev[1]) * 0.6);
  const outLen = Math.min(base, Math.hypot(next[0] - p[0], next[1] - p[1]) * 0.6);

  return {
    smooth: true,
    tension: clamped,
    incoming: [-ux * inLen, -uy * inLen],
    outgoing: [ux * outLen, uy * outLen],
  };
}

export function refreshSmoothCurves(
  curves: Curves | undefined,
  points: Point[],
  closed: boolean,
): Curves | undefined {
  if (!curves) return;
  let changed = false;
  const next: Curves = { ...curves };

  for (const [id, h] of Object.entries(curves)) {
    if (h.tension === undefined && !h.smooth) continue;
    const i = Number(id);
    const updated = smoothHandles(points, i, closed, h.tension ?? 100);
    if (updated) next[i] = updated;
    else delete next[i];
    changed = true;
  }

  if (!changed) return curves;
  return Object.keys(next).length ? next : undefined;
}

export function handles(a: Point, b: Point, start?: Handles, end?: Handles) {
  const x = start?.outgoing;
  const y = end?.incoming;
  if (!x && !y) return;
  return {
    left: x ? add(a, x) : a,
    right: y ? add(b, y) : b,
  };
}

export function divide(points: Point[], curves: Curves | undefined, i: number) {
  const a = points[i],
    j = (i + 1) % points.length,
    b = points[j];
  if (!a || !b) return;
  const pair = handles(a, b, curves?.[i], curves?.[j]);
  if (!pair) return { mid: half(a, b), changes: undefined };
  const left = half(a, pair.left),
    right = half(b, pair.right);
  const center = half(pair.left, pair.right);
  const x = half(left, center),
    y = half(right, center);
  const mid = half(x, y);
  return {
    mid,
    changes: {
      left: diff(left, a),
      right: diff(right, b),
      insert: { incoming: diff(x, mid), outgoing: diff(y, mid), smooth: true },
    },
  };
}

export function remapCurves(
  curves: Curves | undefined,
  before: Point[],
  after: Point[],
  closed: boolean,
  seam: boolean,
) {
  if (!curves || before.length === after.length) return curves;
  const insert = after.length > before.length;
  const long = insert ? after : before,
    short = insert ? before : after;
  const at = seam
    ? short.length
    : long.findIndex(([x, y], i) => x !== short[i]?.[0] || y !== short[i]?.[1]);
  const next: Curves = {};
  for (const [id, h] of Object.entries(curves)) {
    const i = Number(id);
    if (!insert && i === at) continue;
    next[i < at ? i : i + (insert ? 1 : -1)] = h;
  }

  reconnect(next, curves, at, insert, seam, before, after, closed);
  return next;
}

export function mapHandles(
  curves: Curves | undefined,
  transform: (p: Point) => Point,
): Curves | undefined {
  if (!curves) return;
  return Object.fromEntries(
    Object.entries(curves).map(([i, h]) => [
      i,
      {
        ...h,
        incoming: h.incoming && transform(h.incoming),
        outgoing: h.outgoing && transform(h.outgoing),
        inactive: h.inactive && transform(h.inactive),
      },
    ]),
  );
}

export const ellipseHandle = (4 * (Math.SQRT2 - 1)) / 3;

export function ellipse([x, y, w, h]: [number, number, number, number]) {
  const a = w / 2,
    b = h / 2,
    k = ellipseHandle;
  const points: Point[] = [
    [x + a, y],
    [x + w, y + b],
    [x + a, y + h],
    [x, y + b],
  ];
  const vectors: Point[] = [
    [a * k, 0],
    [0, b * k],
    [-a * k, 0],
    [0, -b * k],
  ];
  const curves: Curves = {};
  vectors.forEach((outgoing, i) => {
    curves[i] = { outgoing, incoming: scale(outgoing, -1), smooth: true };
  });
  return { points, curves, closed: true, rounding: 0, joinAnchor: undefined };
}

function reconnect(
  next: Curves,
  curves: Curves,
  at: number,
  insert: boolean,
  seam: boolean,
  before: Point[],
  after: Point[],
  closed: boolean,
) {
  if (seam && insert && curves[0]?.incoming) {
    next[at] = { incoming: curves[0].incoming };
    if (curves[0].outgoing) next[0] = { ...curves[0], incoming: undefined };
    else delete next[0];
  } else if (seam && !insert && curves[at]?.incoming) {
    next[0] = { ...next[0], incoming: curves[at].incoming };
  } else if (insert && at > 0 && (at < before.length || closed)) {
    const parts = divide(before, curves, at - 1)?.changes;
    if (parts) {
      const end = (at + 1) % after.length;
      next[at - 1] = { ...next[at - 1], outgoing: parts.left };
      next[at] = parts.insert;
      next[end] = { ...next[end], incoming: parts.right };
    }
  }
}
