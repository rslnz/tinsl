import { type Curves, mapHandles } from "./bezier.js";
import { ellipseAxes, legacyCircle } from "./circle.js";
import { roundedPath } from "./contour.js";
import type { Video } from "./obs-geometry.js";
import { bounds, H, type Placement, W } from "./scene.js";
import { aspectOf, rotateContour } from "./widget-contour.js";
import type { Point2D } from "./widget-schema.js";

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
  rounded = false,
): { points: Point2D[]; curves: Curves | undefined } {
  const aspect = aspectOf(size);
  if (rounded && closed && !curves) {
    const circle = legacyCircle(points, aspect);
    if (circle) return rotateShape(circle.points, circle.curves, size, degrees, scale, true);
  }

  const angle = (degrees * Math.PI) / 180,
    c = Math.cos(angle),
    s = Math.sin(angle);
  const axes = closed && curves ? ellipseAxes(points, curves) : undefined;
  const rotated = axes
    ? rotateEllipse(axes, aspect, c, s, scale)
    : rotateContour(shapeExtent(points, curves, closed), size, degrees, scale).slice(
        0,
        points.length,
      );
  const distance = (p: Point2D[]) =>
    p.reduce((sum, [x, y], i) => {
      const a = p[i - 1];
      return a ? sum + Math.hypot((x - a[0]) * aspect, y - a[1]) : sum;
    }, 0);
  const k = distance(rotated) / (distance(points) || 1);
  return {
    points: rotated,
    curves: mapHandles(curves, ([x, y]) => [
      (x * c - (y * s) / aspect) * k,
      (x * s * aspect + y * c) * k,
    ]),
  };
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
  if (uniform) {
    const f =
      hx === 0.5
        ? sy
        : hy === 0.5
          ? sx
          : Math.max(1 / Math.max(w, h, 1), (sx * w * w + sy * h * h) / (w * w + h * h || 1));
    sx = sy = f;
  }

  const minX = contain ? 0 : -W / 2;
  const maxX = contain ? W : W * 1.5;
  const minY = contain ? 0 : -H / 2;
  const maxY = contain ? H : H * 1.5;
  const limit = (anchor: number, start: number, length: number, min: number, max: number) =>
    Math.min(
      anchor > start ? (anchor - min) / (anchor - start) : Infinity,
      start + length > anchor ? (max - anchor) / (start + length - anchor) : Infinity,
    );
  const mx = limit(ax, x, w, minX, maxX),
    my = limit(ay, y, h, minY, maxY);
  if (uniform) sx = sy = Math.min(sx, mx, my);
  else {
    sx = Math.min(sx, mx);
    sy = Math.min(sy, my);
  }

  const next = points.map(([px, py]): Point2D => [ax + (px - ax) * sx, ay + (py - ay) * sy]);
  return { points: next, curves: mapHandles(curves, ([u, v]) => [u * sx, v * sy]) };
}

function rotateEllipse(
  axes: NonNullable<ReturnType<typeof ellipseAxes>>,
  aspect: number,
  c: number,
  s: number,
  factor: number,
): Point2D[] {
  const turn = ([x, y]: Point2D): Point2D => [x * c - (y * s) / aspect, x * s * aspect + y * c];
  const u = turn(axes.u),
    v = turn(axes.v);
  const [x, y] = axes.center;
  return [
    [x + u[0] * factor, y + u[1] * factor],
    [x + v[0] * factor, y + v[1] * factor],
    [x - u[0] * factor, y - u[1] * factor],
    [x - v[0] * factor, y - v[1] * factor],
  ];
}

export interface RotationBase {
  points: Point2D[];
  curves?: Curves;
  angle: number;
}

// Reuse the pre-fit geometry so returning to zero restores the original size.
export function rotateTo(item: Placement, size: Video, angle: number) {
  const rotation = angle >= -180 && angle <= 180 ? angle : (((angle % 360) + 540) % 360) - 180;
  const base = item.rotationBase ?? {
    points: item.points ?? [],
    curves: item.curves,
    angle: item.rotation ?? 0,
  };
  const rounded =
    item.target.shape === "round" &&
    base.points.every((_, i) => (item.corners?.[i] ?? item.rounding) === 100);
  const delta = rotation - base.angle;
  const shape =
    delta % 360 === 0
      ? { points: base.points, curves: base.curves }
      : rotateShape(base.points, base.curves, size, delta, 1, item.closed, rounded);
  return { ...shape, rotation, rotationBase: base };
}
