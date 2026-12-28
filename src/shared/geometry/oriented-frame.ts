import { type Box, bounds, H, type Placement, placementBox, W } from "../scene/scene.js";
import type { Point2D } from "../widget/schema.js";
import { add, diff, mapHandles } from "./bezier.js";
import type { Video } from "./obs-geometry.js";
import {
  changeVectorAspect,
  shapeExtent,
  turnVector,
  uniformScaleFactor,
} from "./transform-path.js";

// Rotate in canvas pixels. Logical coordinates have different X and Y scales.
export function orientedFrame(
  item: Pick<Placement, "points" | "curves" | "rotation" | "closed">,
  size: Video,
) {
  const degrees = item.rotation ?? 0;
  const radians = (degrees * Math.PI) / 180;
  const c = Math.cos(radians),
    s = Math.sin(radians);
  const kx = size.width / W,
    ky = size.height / H;
  const local = ([x, y]: Point2D): Point2D => [x * kx * c + y * ky * s, y * ky * c - x * kx * s];
  const world = ([x, y]: Point2D): Point2D => [(x * c - y * s) / kx, (x * s + y * c) / ky];
  const points = (item.points ?? []).map(local);
  const curves = mapHandles(item.curves, local);
  const [x, y, width, height] = bounds(shapeExtent(points, curves, item.closed));
  const at = ([u, v]: Point2D) => world([x + width * u, y + height * v]);

  function resize(w: number, h: number, anchor: Point2D) {
    const ax = x + anchor[0] * width,
      ay = y + anchor[1] * height;
    const sx = width ? w / width : 1,
      sy = height ? h / height : 1;
    return {
      points: points.map(([px, py]) => world([ax + (px - ax) * sx, ay + (py - ay) * sy])),
      curves: mapHandles(curves, ([dx, dy]) => world([dx * sx, dy * sy])),
    };
  }

  return { degrees, c, s, width, height, at, local, resize };
}

// Resize along the shape's axes. Stretching an already rotated path in screen
// coordinates would shear the contour and detach its local cutouts.
function changeAspect(
  shape: Pick<Placement, "points" | "curves" | "rotation" | "closed" | "rotationBase">,
  before: number,
  after: number,
  frame = orientedFrame(shape, { width: W * before, height: H }),
) {
  if (!shape.points?.length) return {};
  const center = frame.at([0.5, 0.5]);

  function transform(v: Point2D): Point2D {
    return changeVectorAspect(v, before, after, frame.c, frame.s);
  }

  // Rebuilding a pivot from the rotated bounding box shifts asymmetric contours.
  const base = shape.rotationBase;
  const unrotate = (point: Point2D) => turnVector(point, before, frame.c, -frame.s);
  const rotationBase = base?.angle
    ? {
        ...base,
        angle: 0,
        points: shape.points.map((p) => add(center, unrotate(diff(p, center)))),
        curves: mapHandles(shape.curves, unrotate),
      }
    : base;

  return {
    points: shape.points.map((p) => add(center, transform(diff(p, center)))),
    curves: mapHandles(shape.curves, transform),
    rotationBase,
  };
}

function adaptMasks(item: Placement, before: number, after: number): Partial<Placement> {
  if (!before || !after || Math.abs(before - after) < 1e-10) return {};
  const cutouts = item.cutouts?.map((cut) =>
    cut.rotation ? { ...cut, ...changeAspect({ ...cut, closed: true }, before, after) } : cut,
  );
  return { cutouts };
}

function insetAspect(item: Placement, aspect: number) {
  const [, , width, height] = placementBox(item);
  return height ? (width * aspect * H) / (height * W) : 0;
}

export function adaptAspect(
  item: Placement,
  before: number,
  after: number,
  destination: Box = item.target.box,
): Partial<Placement> {
  const rotatedMask = item.cutouts?.some((cut) => cut.rotation);
  if (!item.points?.length) {
    if (!rotatedMask) return {};

    // Insets stay in scene units, so each local frame must be measured separately.
    const next = { ...item, target: { ...item.target, box: destination } };
    return adaptMasks(item, insetAspect(item, before), insetAspect(next, after));
  }

  if ((!item.rotation && !rotatedMask) || Math.abs(before - after) < 1e-10) return {};
  const frame = orientedFrame(item, { width: W * before, height: H });
  const shape = item.rotation ? changeAspect(item, before, after, frame) : {};
  if (!rotatedMask || !frame.width || !frame.height) return shape;

  const local = (frame.width * H) / (frame.height * W);
  return { ...shape, ...adaptMasks(item, local, (local * after) / before) };
}

type Frame = ReturnType<typeof orientedFrame>;

function fit(
  frame: Frame,
  width: number,
  height: number,
  anchor: Point2D,
  closed: boolean,
  translate: boolean,
) {
  function candidate(t: number) {
    const next = frame.resize(
      frame.width + (width - frame.width) * t,
      frame.height + (height - frame.height) * t,
      anchor,
    );
    const [x, y, w, h] = bounds(shapeExtent(next.points, next.curves, closed));
    if (w > W + 1e-7 || h > H + 1e-7) return;
    const dx = Math.max(-x, Math.min(0, W - x - w)),
      dy = Math.max(-y, Math.min(0, H - y - h));
    if (!translate && Math.hypot(dx, dy) > 1e-7) return;
    if (translate) next.points = next.points.map(([px, py]) => [px + dx, py + dy]);
    return next;
  }

  const result = candidate(1);
  if (result) return result;
  // Keep the opposite grip stationary when a rotated edge reaches the canvas.
  let low = 0,
    high = 1;
  for (let i = 0; i < 22; i++) {
    const t = (low + high) / 2;
    if (candidate(t)) low = t;
    else high = t;
  }

  return candidate(low) ?? frame.resize(frame.width, frame.height, anchor);
}

export function resizeOriented(
  item: Placement,
  size: Video,
  grip: Point2D,
  delta: Point2D,
  center: boolean,
  uniform: boolean,
  contain = true,
) {
  const frame = orientedFrame(item, size);
  const [dx, dy] = frame.local(delta);
  const [a, b] = grip;
  const k = center ? 2 : 1;
  const { width: w, height: h } = frame;

  let width = Math.max(1, w + dx * (2 * a - 1) * k);
  let height = Math.max(1, h + dy * (2 * b - 1) * k);

  if (uniform && w && h) {
    const factor = uniformScaleFactor(a, b, width / w, height / h, w, h);
    width = w * factor;
    height = h * factor;
  }

  const anchor: Point2D = center ? [0.5, 0.5] : [1 - a, 1 - b];
  return contain
    ? fit(frame, width, height, anchor, !!item.closed, false)
    : frame.resize(width, height, anchor);
}

export function resizeTo(
  item: Placement,
  size: Video,
  axis: "Width" | "Height",
  value: number,
  contain = true,
) {
  const frame = orientedFrame(item, size);
  const { width: w, height: h } = frame;
  const factor = axis === "Width" ? value / (w || 1) : value / (h || 1);
  const width = axis === "Width" || item.lockRatio ? w * factor : w;
  const height = axis === "Height" || item.lockRatio ? h * factor : h;
  return contain
    ? fit(frame, width, height, [0.5, 0.5], !!item.closed, true)
    : frame.resize(width, height, [0.5, 0.5]);
}

export function dimensionLimits(item: Placement, size: Video) {
  if (!item.rotation || !item.points) return size;
  const { c, s } = orientedFrame(item, size);
  const cos = Math.abs(c),
    sin = Math.abs(s);
  const width = Math.min(
    cos > 1e-7 ? size.width / cos : Infinity,
    sin > 1e-7 ? size.height / sin : Infinity,
  );
  const height = Math.min(
    sin > 1e-7 ? size.width / sin : Infinity,
    cos > 1e-7 ? size.height / cos : Infinity,
  );
  return { width, height };
}
