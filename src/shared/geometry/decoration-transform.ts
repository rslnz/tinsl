import { type Box, bounds, H, type Placement, W } from "../scene/scene.js";
import type { Point2D } from "../widget/schema.js";
import { mapHandles } from "./bezier.js";
import type { Video } from "./obs-geometry.js";
import { resizeTo } from "./oriented-frame.js";
import { shapeExtent } from "./transform-path.js";

export function remapGeometry(item: Placement, from: Box, to: Box): Partial<Placement> {
  if (!item.points?.length || !from[2] || !from[3] || from.every((n, i) => n === to[i])) return {};

  const sx = to[2] / from[2];
  const sy = to[3] / from[3];
  return {
    points: item.points.map(
      ([x, y]): Point2D => [to[0] + (x - from[0]) * sx, to[1] + (y - from[1]) * sy],
    ),
    // Bézier handles are relative to their point and must not be translated.
    curves: mapHandles(item.curves, ([x, y]) => [x * sx, y * sy]),
    rotationBase: undefined,
  };
}

function clampRange(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

export function decorationBox(item: Placement, size: Video): Box {
  const [x, y, w, h] = item.points
    ? bounds(shapeExtent(item.points, item.curves, item.closed))
    : item.target.box;
  return [(x * size.width) / W, (y * size.height) / H, (w * size.width) / W, (h * size.height) / H];
}

export function transformBox(
  item: Placement,
  size: Video,
  field: "X" | "Y" | "Width" | "Height" | "Diameter",
  value: number,
  contain = true,
): Partial<Placement> {
  if (item.points && item.rotation && (field === "Width" || field === "Height"))
    return resizeTo(item, size, field, value, contain);
  const [x, y, w, h] = decorationBox(item, size);
  const { width, height } = dimensions(item, size, field, value, w, h, contain);
  const rawLeft = field === "X" ? value : x + (w - width) / 2;
  const rawTop = field === "Y" ? value : y + (h - height) / 2;
  const minX = contain ? 0 : -size.width / 2;
  const maxX = contain ? size.width : size.width * 1.5;
  const minY = contain ? 0 : -size.height / 2;
  const maxY = contain ? size.height : size.height * 1.5;
  const left = clampRange(rawLeft, minX, maxX - width);
  const top = clampRange(rawTop, minY, maxY - height);

  const box: Box = [
    (left * W) / size.width,
    (top * H) / size.height,
    (width * W) / size.width,
    (height * H) / size.height,
  ];
  if (!item.points) return { target: { ...item.target, box } };

  return {
    ...(item.curves
      ? {
          curves: mapHandles(item.curves, ([u, v]) => [
            (u * width) / (w || 1),
            (v * height) / (h || 1),
          ]),
        }
      : {}),
    points: item.points.map(
      ([px, py]): Point2D => [
        box[0] + (((px * size.width) / W - x) * box[2]) / (w || 1),
        box[1] + (((py * size.height) / H - y) * box[3]) / (h || 1),
      ],
    ),
  };
}

function dimensions(
  item: Placement,
  size: Video,
  field: string,
  value: number,
  w: number,
  h: number,
  contain: boolean,
) {
  if (item.lockRatio && w > 0 && h > 0 && (field === "Width" || field === "Height")) {
    const raw = value / (field === "Width" ? w : h);
    const factor = contain ? Math.min(raw, size.width / w, size.height / h) : raw;
    return { width: w * factor, height: h * factor };
  }

  return {
    width: field === "Width" || field === "Diameter" ? value : w,
    height: field === "Height" || field === "Diameter" ? value : h,
  };
}
