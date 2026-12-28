import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { H, W } from "../../../shared/scene/scene.js";
import type { Point2D } from "../../../shared/widget/schema.js";

export function position([x, y]: Point2D) {
  return { left: `${(100 * x) / W}%`, top: `${(100 * y) / H}%` };
}

export function innerRect(el: HTMLElement): DOMRect {
  return (el.querySelector("[data-inner]") ?? el).getBoundingClientRect();
}

export function clientToCanvas(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  snapTo?: Video,
): Point2D {
  const point = deltaToCanvas(clientX - rect.left, clientY - rect.top, rect);
  return snapTo ? pixelDelta(...point, snapTo) : point;
}

export function deltaToCanvas(dx: number, dy: number, rect: DOMRect): Point2D {
  if (rect.width <= 0 || rect.height <= 0) return [0, 0];
  return [(dx * W) / rect.width, (dy * H) / rect.height];
}

// Round ties away from zero so a reverse drag cancels the original displacement.
export function roundDelta(value: number): number {
  return Math.sign(value) * Math.round(Math.abs(value));
}

export function pixelDelta(dx: number, dy: number, size: Video): Point2D {
  return [
    (roundDelta((dx * size.width) / W) * W) / size.width,
    (roundDelta((dy * size.height) / H) * H) / size.height,
  ];
}

export function canvasDistancePx(a: Point2D, b: Point2D, rect: DOMRect): number {
  return Math.hypot(((a[0] - b[0]) * rect.width) / W, ((a[1] - b[1]) * rect.height) / H);
}

export function canvasToPixels(points: readonly Point2D[], { width, height }: Video): Point2D[] {
  return points.map(([x, y]) => [(x * width) / W, (y * height) / H]);
}
