import { aspectOf, bounds, H, type Placement, W } from "../scene/scene.js";
import type { Point2D } from "../widget/schema.js";
import { type Curves, mapHandles } from "./bezier.js";
import { ellipseAxes } from "./circle.js";
import { roundedPath } from "./contour.js";
import type { Video } from "./obs-geometry.js";

export function turnVector(
  [x, y]: Point2D,
  aspect: number,
  cos: number,
  sin: number,
  factor = 1,
): Point2D {
  return [(x * cos - (y * sin) / aspect) * factor, (x * sin * aspect + y * cos) * factor];
}

export function changeVectorAspect(
  vector: Point2D,
  before: number,
  after: number,
  c: number,
  s: number,
): Point2D {
  const local = turnVector(vector, before, c, -s);
  return turnVector(local, after, c, s);
}

export function rotateContour(
  points: Point2D[],
  size: Video,
  degrees: number,
  factor = 1,
): Point2D[] {
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const aspect = aspectOf(size);
  const [left, top, width, height] = bounds(points);
  const cx = left + width / 2;
  const cy = top + height / 2;

  return points.map(([x, y]) => {
    const [dx, dy] = turnVector([x - cx, y - cy], aspect, cos, sin, factor);
    return [cx + dx, cy + dy];
  });
}

export function shapeExtent(points: Point2D[], curves: Curves | undefined, closed = false) {
  if (!curves) return points;
  const axes = closed ? ellipseAxes(points, curves) : undefined;
  if (!axes) return [...points, ...roundedPath(points, closed, 0, 1, undefined, curves)];
  const {
    center: [x, y],
    u,
    v,
  } = axes;
  const rx = Math.hypot(u[0], v[0]),
    ry = Math.hypot(u[1], v[1]);
  return [...points, [x - rx, y - ry], [x + rx, y + ry]] as Point2D[];
}

export function rotateShape(
  points: Point2D[],
  curves: Curves | undefined,
  size: Video,
  degrees: number,
  scale = 1,
  closed = false,
): { points: Point2D[]; curves: Curves | undefined } {
  const aspect = aspectOf(size);
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  const axes = closed && curves ? ellipseAxes(points, curves) : undefined;
  const rotated = axes
    ? rotateEllipse(axes, aspect, cos, sin, scale)
    : rotateContour(shapeExtent(points, curves, closed), size, degrees, scale).slice(
        0,
        points.length,
      );

  return {
    points: rotated,
    curves: mapHandles(curves, (v) => turnVector(v, aspect, cos, sin, scale)),
  };
}

export function uniformScaleFactor(
  hx: number,
  hy: number,
  sx: number,
  sy: number,
  w: number,
  h: number,
): number {
  if (hx === 0.5) return sy;
  if (hy === 0.5) return sx;
  return Math.max(1 / Math.max(w, h, 1), (sx * w * w + sy * h * h) / (w * w + h * h || 1));
}

export function resizeShape(
  points: Point2D[],
  curves: Curves | undefined,
  [hx, hy]: Point2D,
  dx: number,
  dy: number,
  center: boolean,
  uniform: boolean,
  closed = false,
  contain = true,
) {
  const [x, y, w, h] = bounds(shapeExtent(points, curves, closed));
  const ax = x + w * (center ? 0.5 : 1 - hx),
    ay = y + h * (center ? 0.5 : 1 - hy);
  function factor(handle: number, delta: number, length: number) {
    if (handle === 0.5 || !length) return 1;
    return Math.max(1 / length, 1 + (delta * (center ? 2 : 1) * (handle === 0 ? -1 : 1)) / length);
  }

  let sx = factor(hx, dx, w),
    sy = factor(hy, dy, h);
  if (uniform) sx = sy = uniformScaleFactor(hx, hy, sx, sy, w, h);

  if (contain) {
    const limit = (anchor: number, start: number, length: number, max: number) => {
      if (anchor < 0 || anchor > max) return Infinity;
      return Math.min(
        anchor > start ? anchor / (anchor - start) : Infinity,
        start + length > anchor ? (max - anchor) / (start + length - anchor) : Infinity,
      );
    };

    const mx = limit(ax, x, w, W),
      my = limit(ay, y, h, H);
    if (uniform) sx = sy = Math.min(sx, mx, my);
    else {
      sx = Math.min(sx, mx);
      sy = Math.min(sy, my);
    }
  }

  const next = points.map(([px, py]): Point2D => [ax + (px - ax) * sx, ay + (py - ay) * sy]);
  return { points: next, curves: mapHandles(curves, ([u, v]) => [u * sx, v * sy]) };
}

function rotateEllipse(
  axes: NonNullable<ReturnType<typeof ellipseAxes>>,
  aspect: number,
  cos: number,
  sin: number,
  factor: number,
): Point2D[] {
  const u = turnVector(axes.u, aspect, cos, sin, factor);
  const v = turnVector(axes.v, aspect, cos, sin, factor);
  const [x, y] = axes.center;

  return [
    [x + u[0], y + u[1]],
    [x + v[0], y + v[1]],
    [x - u[0], y - u[1]],
    [x - v[0], y - v[1]],
  ];
}

export interface RotationBase {
  points: Point2D[];
  curves?: Curves;
  angle: number;
}

export function normalizedRotation(angle: number) {
  return angle >= -180 && angle <= 180 ? angle : (((angle % 360) + 540) % 360) - 180;
}

export function rotateTo(item: Placement, size: Video, angle: number) {
  const rotation = normalizedRotation(angle);
  const base = item.rotationBase ?? {
    points: item.points ?? [],
    curves: item.curves,
    angle: item.rotation ?? 0,
  };
  const delta = rotation - base.angle;
  const shape =
    delta % 360 === 0
      ? { points: base.points, curves: base.curves }
      : rotateShape(base.points, base.curves, size, delta, 1, item.closed);
  return { ...shape, rotation, rotationBase: base };
}
