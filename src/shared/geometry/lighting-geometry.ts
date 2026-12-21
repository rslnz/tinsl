import type { Lighting, Point2D } from "../widget/schema.js";

const radians = Math.PI / 180;
const halfThickness = 10;
const epsilon = 1e-8;
type Beam = (fraction: number) => Point2D[][];
type Optics = Pick<Lighting, "distance" | "spread" | "tilt">;

export function beamAngles(tilt: number, spread: number) {
  const half = spread * 0.9;
  return { start: tilt - half, end: tilt + half };
}

function cross(a: Point2D, b: Point2D, c: Point2D): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function chain(points: Point2D[]): Point2D[] {
  const line: Point2D[] = [];
  for (const point of points) {
    while (
      line.length > 1 &&
      cross(line.at(-2) as Point2D, line.at(-1) as Point2D, point) <= epsilon
    )
      line.pop();
    line.push(point);
  }

  line.pop();
  return line;
}

// All pieces need the same winding so an overlap is lit only once.
function hull(points: Point2D[]): Point2D[] {
  if (points.length < 3) return [];
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return [...chain(points), ...chain(points.reverse())];
}

interface Ray {
  far: Point2D;
  cap: Point2D;
}

function aperture(angle: number, half: number, reach: number): Ray[] {
  if (!half) return [];
  const steps = 2 * Math.ceil(half / (4 * radians));
  const rays: Ray[] = [];
  const tangent = Math.acos(Math.min(1, Math.abs(Math.cos(angle))));
  const crossing = Math.max(0, 1 - tangent / half);
  for (let i = 0; i <= steps; i++) {
    const t = (2 * i) / steps - 1;
    const theta = half * t;
    const far: Point2D = [reach * Math.cos(angle + theta), reach * Math.sin(angle + theta)];
    // Narrow grazing beams taper to a tip. A full fan retains its semicircle.
    // Only off-axis rays change, so the center always reaches the requested distance.
    const radial = Math.cos((t * Math.PI) / 2);
    const capLength = radial + (1 - Math.sin(half)) * (1 - Math.abs(t) - radial);
    const trim = crossing * reach * (Math.cos(theta) - capLength);
    const cap: Point2D = [far[0] - trim * Math.cos(angle), far[1] - trim * Math.sin(angle)];
    rays.push({ far, cap });
  }

  return rays;
}

function appendRays(
  vertices: Point2D[],
  rays: Ray[],
  a: number,
  b: number,
  t: number,
  leading: boolean,
) {
  for (const ray of rays) {
    const [along, across] = leading ? ray.cap : ray.far;
    vertices.push([a + along * t, b + across * t]);
  }
}

function source(length: number, left: boolean, { distance, spread, tilt }: Optics) {
  const angle = (left ? 1 : -1) * (tilt - 90) * radians;
  const ux = Math.cos(angle),
    uy = Math.sin(angle);
  const rays = aperture(angle, Math.max(0, spread) * 0.9 * radians, distance);
  const half = length / 2;

  // Every ray converges toward the same point on the axis. Measure reach
  // from the leading end so a beam parallel to the source keeps its length.
  const lead = Math.abs(ux) * half;
  return (t: number) => {
    const vertices: Point2D[] = [];
    const radius = halfThickness * Math.sqrt(t);
    const convergence = (-Math.min(0, spread) * t) / 100;
    const advance = distance * t + lead * convergence;
    for (const sign of [-1, 1]) {
      const x = half * (1 + sign);
      for (const offset of [-radius, radius]) {
        const a = x - uy * offset,
          b = ux * offset;
        vertices.push([a, b]);
        if (!rays.length) {
          vertices.push([
            a + (half - a) * convergence + ux * advance,
            b * (1 - convergence) + uy * advance,
          ]);
        }

        appendRays(vertices, rays, a, b, t, sign * tilt > 0);
      }
    }

    return hull(vertices);
  };
}

function clip(points: Point2D[], distance: (p: Point2D) => number): Point2D[] {
  const result: Point2D[] = [];
  let a = points.at(-1);
  if (!a) return result;
  let da = distance(a);
  for (const b of points) {
    const db = distance(b);
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db);
      result.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }

    if (db >= 0) result.push(b);
    a = b;
    da = db;
  }

  return result;
}

interface Leg {
  origin: Point2D;
  start: number;
  length: number;
  cos: number;
  sin: number;
}

function segments(path: readonly Point2D[]): Leg[] {
  const legs: Leg[] = [];
  let start = 0;
  for (const [i, origin] of path.entries()) {
    const next = path[i + 1];
    if (!next) break;
    const dx = next[0] - origin[0],
      dy = next[1] - origin[1];
    const length = Math.hypot(dx, dy);
    if (length < epsilon) continue;
    const cos = dx / length,
      sin = dy / length;
    const last = legs.at(-1);
    if (last && last.cos * cos + last.sin * sin > 1 - epsilon) last.length += length;
    else legs.push({ origin, start, length, cos, sin });
    start += length;
  }

  return legs;
}

function sample(
  points: Point2D[],
  steps: (a: Point2D, b: Point2D) => number,
  convert: (p: Point2D) => Point2D,
) {
  const result: Point2D[] = [];
  let a = points.at(-1);
  if (!a) return result;
  for (const b of points) {
    const n = steps(a, b);
    for (let i = 1; i < n; i++)
      result.push(convert([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]));
    result.push(convert(b));
    a = b;
  }

  return result;
}

function arc(points: Point2D[], leg: Leg, angle: number, side: number) {
  const theta = ([x, y]: Point2D) =>
    Math.abs(y) < epsilon ? 0 : Math.min(angle, Math.max(0, x / Math.abs(y)));
  const phi = Math.atan2(leg.sin, leg.cos) - side * angle;
  return sample(
    points,
    (a, b) => Math.ceil(Math.abs(theta(b) - theta(a)) / (4 * radians)),
    (p) => {
      const axis = phi + side * theta(p);
      return [leg.origin[0] - Math.sin(axis) * p[1], leg.origin[1] + Math.cos(axis) * p[1]];
    },
  );
}

interface Turn {
  arc: number;
  slope: number;
  limit: number;
}

function wave(legs: Leg[], length: number, side: number) {
  const angles = legs.map((b, i) => {
    const a = legs[i - 1];
    return a ? side * Math.atan2(a.cos * b.sin - a.sin * b.cos, a.cos * b.cos + a.sin * b.sin) : 0;
  });
  const slopes = angles.map((angle) => Math.tan(Math.max(0, angle) / 2));
  const capacity = legs.map((leg, i) => leg.length / ((slopes[i] ?? 0) + (slopes[i + 1] ?? 0)));
  const turns = angles.map((angle, i) => ({
    arc: Math.max(0, -angle),
    slope: slopes[i] ?? 0,
    limit: Math.min(capacity[i - 1] ?? Infinity, capacity[i] ?? Infinity),
  }));
  const total = (d: number) => turns.reduce((sum, t) => sum + d * t.arc - 2 * trim(t, d), 0);
  const ratio = (x: number) => Math.max(0, Math.min(1, x / length));
  return (outline: Point2D[]) => {
    const half = clip(outline, (p) => side * p[1]);
    if (!half.some((p) => side * p[1] > epsilon)) return [];
    const points = sample(
      half,
      (a, b) => Math.ceil(Math.abs(a[1] - b[1]) / 16),
      ([x, y]) => [x + total(Math.abs(y)) * ratio(x), y],
    );
    return wrap(points, legs, turns, side);
  };
}

// At depth d the outer arc adds d times its angle. On the inside the
// intersection consumes d*tan(angle/2) on each side, up to the available length.
function trim(turn: Turn | undefined, d: number) {
  return turn ? turn.slope * Math.min(turn.limit, d) : 0;
}

function wrap(points: Point2D[], legs: Leg[], turns: Turn[], side: number) {
  const pieces: Point2D[][] = [];
  let rest = points;
  for (const [i, leg] of legs.entries()) {
    const angle = turns[i]?.arc ?? 0;
    if (angle > epsilon) {
      const end = ([x, y]: Point2D) => angle * Math.abs(y) - x;
      const sector = clip(rest, end);
      pieces.push(arc(sector, leg, angle, -side));
      rest = clip(rest, (p) => -end(p)).map((p) => [-end(p), p[1]]);
    }

    const next = turns[i + 1];
    const boundary = ([x, y]: Point2D) => leg.length - trim(next, Math.abs(y)) - x;
    const face = next ? clip(rest, boundary) : rest;
    pieces.push(
      face.map(
        ([x, y]): Point2D => [
          leg.origin[0] + leg.cos * x - leg.sin * y,
          leg.origin[1] + leg.sin * x + leg.cos * y,
        ],
      ),
    );
    if (!next) break;
    // Move only the unconsumed part into the next leg's coordinates.
    rest = clip(rest, (p) => -boundary(p)).map(([x, y]) => [
      x - leg.length + 2 * trim(next, Math.abs(y)),
      y,
    ]);
    if (rest.length < 3) break;
  }

  return pieces.filter((p) => p.length >= 3);
}

export function projectBeam(path: readonly Point2D[], left: boolean, light: Optics): Beam {
  const legs = segments(path),
    last = legs.at(-1);
  if (!last) return () => [];
  const length = last.start + last.length;
  const emit = source(length, left, light);
  if (legs.length === 1)
    return (t) => [
      emit(t).map(([x, y]) => [
        last.origin[0] + x * last.cos - y * last.sin,
        last.origin[1] + x * last.sin + y * last.cos,
      ]),
    ];
  const above = wave(legs, length, -1),
    below = wave(legs, length, 1);
  return (t) => {
    const outline = emit(t);
    return [...above(outline), ...below(outline)];
  };
}

export const beamLevels = Array.from({ length: 64 }, (_, i) => 1 - (i + 0.5) / 64);

export function beamBounds(beam: Beam): Point2D[] {
  const outer = beam(1);
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  function include(pieces: Point2D[][]) {
    for (const polygon of pieces) {
      for (const [x, y] of polygon) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }

  include(outer);
  // On a bend the widest cross section can occur before the beam tip.
  if (outer.length > 1) for (const t of beamLevels) include(beam(t));
  return outer.length
    ? [
        [left, top],
        [right, bottom],
      ]
    : [];
}
