import type { Video } from "../geometry/obs-geometry.js";
import { initialPath } from "../geometry/path-edit.js";
import { type Placement, screen } from "../scene/scene.js";
import type { Point2D } from "./schema.js";

type Shape = "frame" | "circle" | "line" | "freeform";

export interface WidgetLayout {
  shape: Shape;
  size: Video;
  frameSize: Video;
  crop: boolean;
  contain?: boolean;
  auto?: boolean;
  points?: Point2D[];
}

export function lineEdge(size?: Video): "Top" | "Left" | undefined {
  if (size?.height === 1) return "Top";
  if (size?.width === 1) return "Left";
}

export function onLine(item: Placement, size?: Video): Placement {
  const edge = lineEdge(size);
  if (!edge || item.target.id !== screen.id) return item;

  return {
    ...item,
    target: screen,
    points: undefined,
    pointShape: undefined,
    closed: undefined,
    edge,
    offset: 0,
    insets: undefined,
  };
}

export function initialLayout(size: Video): WidgetLayout {
  const line = lineEdge(size);
  return {
    size,
    shape: line ? "line" : "frame",
    frameSize: line ? { width: 1920, height: 1080 } : size,
    crop: false,
    auto: false,
  };
}

export function changeShape(layout: WidgetLayout, shape: Shape): WidgetLayout {
  if (shape === layout.shape) return layout;

  const { width, height } = layout.frameSize;
  const diameter = Math.min(width, height);
  let size = layout.frameSize;

  if (shape === "freeform")
    return { ...layout, size, shape, points: layout.points ?? initialPath() };
  if (shape === "circle") size = { width: diameter, height: diameter };
  if (shape === "line") size = { width, height: 1 };

  return { ...layout, shape, size, crop: shape === "line" ? false : layout.crop };
}

export function resizeLayout(layout: WidgetLayout, size: Video): WidgetLayout {
  if (lineEdge(size)) return { ...changeShape(layout, "line"), size };
  if (layout.shape === "circle") return { ...layout, size };

  const shape = layout.shape === "line" ? "frame" : layout.shape;
  return { ...layout, shape, size, frameSize: size };
}

export function shapeItem(item: Placement, layout?: WidgetLayout): Placement {
  if (!layout || item.target.id !== screen.id) return item;

  if (layout.shape === "line") return onLine(item, layout.size);
  if (layout.shape === "circle") return { ...item, target: { ...screen, shape: "round" } };
  if (layout.shape === "freeform")
    return { ...item, points: layout.points, offset: 0, insets: undefined };

  return item;
}
