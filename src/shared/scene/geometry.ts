import { roundedPath } from "../geometry/contour.js";
import type { Video } from "../geometry/obs-geometry.js";
import { pointPosition } from "../geometry/point-shape.js";
import { pointBounds } from "../geometry/points.js";
import type { Point2D } from "../widget/schema.js";
import type { Box, Insets, Kind, Placement, Source } from "./scene.js";

export const W = 1280,
  H = 720;

export const screen: Source = { id: "screen", name: "Entire screen", box: [0, 0, W, H], z: 0 };

export const blank = -2;

export function aspectOf(size: Video): number {
  return (size.width * H) / (size.height * W);
}

export function bounds(points: readonly Point2D[]): Box {
  const { left, top, right, bottom } = pointBounds(points);
  return [left, top, right - left, bottom - top];
}

export function insetLimit(size: number): number {
  return Math.max(0, Math.min(80, Math.floor(size / 2) - 2));
}

export function changeInset(
  item: Placement,
  side: keyof Insets,
  value?: number,
): Partial<Insets> | undefined {
  const next = { ...item.insets };

  if (value === undefined || value === item.offset) delete next[side];
  else next[side] = value;

  return Object.keys(next).length ? next : undefined;
}

export function usesParticleInsets(item: Placement, kind: Kind | undefined): boolean {
  return kind === "snow" && !item.points;
}

export function insetRange(item: Placement) {
  const [, , w, h] = item.target.box;
  const entireScene = item.scene !== blank && item.target.id === screen.id;
  const min = item.contain || entireScene ? 0 : -40;
  const max = insetLimit(Math.min(w, h));
  // Limit the displayed and rendered value without losing the stored offset on a toggle.
  return { min, max, value: Math.max(min, Math.min(max, item.offset)) };
}

export function placementInsets(item: Placement): Insets {
  const [, , w, h] = item.target.box;
  const { min, value: uniform } = insetRange(item);
  const horizontal = insetLimit(w),
    vertical = insetLimit(h);

  return {
    Top: Math.max(min, Math.min(vertical, item.insets?.Top ?? uniform)),
    Right: Math.max(min, Math.min(horizontal, item.insets?.Right ?? uniform)),
    Bottom: Math.max(min, Math.min(vertical, item.insets?.Bottom ?? uniform)),
    Left: Math.max(min, Math.min(horizontal, item.insets?.Left ?? uniform)),
  };
}

export function placementBox(item: Placement): Box {
  const [x, y, w, h] = item.target.box;
  const { Top, Right, Bottom, Left } = placementInsets(item);

  return [x + Left, y + Top, w - Left - Right, h - Top - Bottom];
}

export function outline(item: Placement): Point2D[] {
  return sourceOutline({ ...item.target, box: placementBox(item) });
}

export function sourceOutline(target: Source): Point2D[] {
  const [x, y, w, h] = target.box;

  if (target.shape === "round")
    return Array.from({ length: 48 }, (_, i) => {
      const a = (i * Math.PI) / 24 - (3 * Math.PI) / 4;
      return [x + (w * (1 + Math.cos(a))) / 2, y + (h * (1 + Math.sin(a))) / 2];
    });

  const skew = Math.min(28, w / 2);

  if (target.shape === "cut")
    return [
      [x + skew, y],
      [x + w, y],
      [x + w - skew, y + h],
      [x, y + h],
    ];

  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
}

export function closedPath(item: Placement): boolean {
  if (item.pointShape) return false;
  return item.points ? !!item.closed && item.points.length >= 3 : item.edge === "Around";
}

export function pathOf(item: Placement): Point2D[] {
  if (item.pointShape) return [pointPosition(item.target.box, item.pointShape)];
  if (item.points)
    return roundedPath(
      item.points,
      closedPath(item),
      item.rounding ?? 0,
      item.aspect ?? 1,
      item.corners,
      item.curves,
    );

  const loop = outline(item);
  if (item.edge === "Around") return loop;

  const n = loop.length / 4,
    start = ["Top", "Right", "Bottom", "Left"].indexOf(item.edge) * n;
  const part = [...loop, ...loop].slice(start, start + n + 1);

  return item.edge === "Bottom" || item.edge === "Left" ? part.reverse() : part;
}

export function hit(source: Source, [x, y]: Point2D): boolean {
  const [a, b, w, h] = source.box;
  if (w <= 0 || h <= 0) return false;
  if (source.shape === "round") return ((x - a) / w - 0.5) ** 2 + ((y - b) / h - 0.5) ** 2 <= 0.25;

  const skew = source.shape === "cut" ? Math.min(28, w / 2) : 0;

  return (
    y >= b && y <= b + h && x >= a + skew * (1 - (y - b) / h) && x <= a + w - (skew * (y - b)) / h
  );
}
