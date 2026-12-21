import type { Box } from "../scene/scene.js";
import type { DecorEffect, Point2D } from "../widget/schema.js";

// Coordinates are percentages of the target, independent of a linked style.
export interface PointShape {
  x: number;
  y: number;
}

export function isPointShape(value: unknown): value is PointShape {
  if (!value || typeof value !== "object") return false;
  const point = value as Record<string, unknown>;
  const between = (n: unknown, min: number, max: number) =>
    typeof n === "number" && n >= min && n <= max;
  return between(point.x, 0, 100) && between(point.y, 0, 100);
}

export function pointPosition([x, y, w, h]: Box, point: PointShape): Point2D {
  return [x + (w * point.x) / 100, y + (h * point.y) / 100];
}

export function pointLine(box: Box, point: PointShape, end?: Point2D): Point2D[] {
  const start = pointPosition(box, point);
  const length = box[2] * 0.25;
  const next: Point2D = end ?? [start[0] + (point.x > 75 ? -length : length), start[1]];
  if (Math.hypot(next[0] - start[0], next[1] - start[1]) < 0.01) return [];
  return [start, next];
}

// A snow patch, tuft or icicle has a short base centered on its anchor.
export function pointFootprint(effect: DecorEffect, center: Point2D): Point2D[] {
  const [x, y] = center;
  const size = effect.size ?? 24;
  if (effect.type === "cap")
    return [
      [x - size, y],
      [x + size, y],
    ];
  if (effect.type === "icicles") {
    const half = Math.max(6, size * 0.23);
    return [
      [x - half, y],
      [x + half, y],
    ];
  }

  if (effect.type === "tinsel" || effect.kind === "tinsel") {
    const half = Math.max(4, size * 0.32);
    return [
      [x - half, y],
      [x + half, y],
    ];
  }

  return [center];
}
