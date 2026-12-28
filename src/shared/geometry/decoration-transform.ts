import {
  aspectOf,
  type Box,
  bounds,
  closedPath,
  H,
  type Kind,
  outline,
  type Placement,
  pathOf,
  screen,
  usesParticleInsets,
  W,
} from "../scene/scene.js";
import type { Point2D } from "../widget/schema.js";
import { mapHandles } from "./bezier.js";
import type { Video } from "./obs-geometry.js";
import { adaptAspect, resizeTo } from "./oriented-frame.js";
import { pointFromPosition, pointPosition } from "./point-shape.js";
import { shapeExtent } from "./transform-path.js";

export function canvasChanged(item: Placement, video: Video): boolean {
  const before = item.pixelCanvas;
  if (before) return before.width !== video.width || before.height !== video.height;
  return !!(item.points || item.cutouts?.length) && (item.aspect ?? 1) !== aspectOf(video);
}

function geometryScale(item: Placement, from: Box, to: Box, video?: Video) {
  const previous = item.pixelCanvas;
  if (!previous) return { sx: to[2] / from[2], sy: to[3] / from[3] };

  // Fixed shapes follow the source origin. Only video resolution changes their normalized size.
  const size = video ?? previous;
  return { sx: previous.width / size.width, sy: previous.height / size.height };
}

function needsRemap(item: Placement, from: Box, to: Box, resized: boolean) {
  if (!from[2] || !from[3] || !to[2] || !to[3]) return false;
  if (resized) return true;
  if (item.points) return from.some((n, i) => n !== to[i]);

  // Implicit paths and point anchors already follow a translated source.
  return !!(item.pixelCanvas || item.cutouts?.length) && (from[2] !== to[2] || from[3] !== to[3]);
}

export function placementPath(item: Placement, kind?: Kind) {
  if (item.points) return { points: item.points, closed: item.closed };
  if (usesParticleInsets(item, kind)) return { points: outline(item), closed: true };
  return { points: pathOf(item), closed: closedPath(item) };
}

function pixelReference(item: Placement, { width, height }: Video) {
  return {
    pixelCanvas: { ...item.pixelCanvas, width, height },
    aspect: aspectOf({ width, height }),
  };
}

export function resizeScreenGeometry(
  item: Placement,
  video: Video,
  kind?: Kind,
): Partial<Placement> {
  if (!item.pixelCanvas) {
    const aspect = aspectOf(video);
    return { ...adaptAspect(item, item.aspect ?? 1, aspect), aspect };
  }

  if (!item.pointShape) {
    return remapGeometry(item, { from: screen.box, to: screen.box, video, kind });
  }

  // A custom area's point is stored locally, but its fixed position is relative to the screen.
  const { box } = item.target;
  const position = pointPosition(pixelBox(box, item.pixelCanvas), item.pointShape);
  return {
    ...pixelReference(item, video),
    pointShape: pointFromPosition(pixelBox(box, video), position, item.pointShape),
  };
}

interface GeometryChange {
  from: Box;
  to: Box;
  video?: Video;
  kind?: Kind;
}

export function remapGeometry(
  item: Placement,
  { from, to, video, kind }: GeometryChange,
): Partial<Placement> {
  const resized = video && canvasChanged(item, video);
  if (!needsRemap(item, from, to, !!resized)) return {};

  const { sx, sy } = geometryScale(item, from, to, video);
  const aspect = video ? aspectOf(video) : (item.aspect ?? 1);
  if (!item.pixelCanvas && !item.points) {
    return { ...adaptAspect(item, item.aspect ?? 1, aspect, to), aspect };
  }

  const reference = resized && video && item.pixelCanvas ? pixelReference(item, video) : {};

  if (item.pointShape) {
    const { x, y } = item.pointShape;
    return {
      ...reference,
      pointShape: {
        ...item.pointShape,
        x: (x * from[2] * sx) / to[2],
        y: (y * from[3] * sy) / to[3],
      },
    };
  }

  const adjusted = item.pixelCanvas
    ? {}
    : adaptAspect(item, item.aspect ?? aspect, (aspect * sx) / sy);
  return {
    ...reference,
    ...(video && !item.pixelCanvas && { aspect }),
    ...remapPath(item, { from, to, kind }, sx, sy, adjusted),
  };
}

function remapPath(
  item: Placement,
  { from, to, kind }: GeometryChange,
  sx: number,
  sy: number,
  adjusted: Partial<Placement>,
): Partial<Placement> {
  const { points, closed } = placementPath(item, kind);
  const point = ([x, y]: Point2D): Point2D => [
    to[0] + (x - from[0]) * sx,
    to[1] + (y - from[1]) * sy,
  ];
  const vector = ([x, y]: Point2D): Point2D => [x * sx, y * sy];
  const base = item.rotation ? (adjusted.rotationBase ?? item.rotationBase) : undefined;

  return {
    ...(!item.points && { closed }),
    ...(adjusted.cutouts && { cutouts: adjusted.cutouts }),
    points: (adjusted.points ?? points).map(point),
    curves: mapHandles(adjusted.curves ?? item.curves, vector),
    rotationBase: base && {
      ...base,
      points: base.points.map(point),
      curves: mapHandles(base.curves, vector),
    },
  };
}

export function pixelBox([x, y, w, h]: Box, size: Video): Box {
  return [(x * size.width) / W, (y * size.height) / H, (w * size.width) / W, (h * size.height) / H];
}

function clampRange(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

export function decorationBox(item: Placement, size: Video): Box {
  const box = item.points
    ? bounds(shapeExtent(item.points, item.curves, item.closed))
    : item.target.box;
  return pixelBox(box, size);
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

  const left = contain ? clampRange(rawLeft, 0, size.width - width) : rawLeft;
  const top = contain ? clampRange(rawTop, 0, size.height - height) : rawTop;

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
