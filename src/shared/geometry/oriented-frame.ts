import { bounds, H, type Placement, W } from "../scene/scene.js";
import type { Point2D } from "../widget/schema.js";
import { mapHandles } from "./bezier.js";
import type { Video } from "./obs-geometry.js";
import { shapeExtent } from "./transform-path.js";

// Rotate in canvas pixels. Logical coordinates have different X and Y scales.
export function orientedFrame(item: Placement, size: Video) {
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

  return frame.resize(
    frame.width + (width - frame.width) * low,
    frame.height + (height - frame.height) * low,
    anchor,
  );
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
    const sx = width / w;
    const sy = height / h;
    const factor =
      a === 0.5
        ? sy
        : b === 0.5
          ? sx
          : Math.max(1 / Math.max(w, h), (sx * w * w + sy * h * h) / (w * w + h * h));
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
