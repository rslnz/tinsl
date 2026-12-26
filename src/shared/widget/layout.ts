import type { Video } from "../geometry/obs-geometry.js";
import { type Placement, screen } from "../scene/scene.js";

type Shape = "frame" | "line";

export interface WidgetLayout {
  shape: Shape;
  size: Video;
  frameSize: Video;
  crop: boolean;
  contain?: boolean;
  auto?: boolean;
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

export function isLayoutContained(layout?: WidgetLayout): boolean {
  return Boolean(layout && !layout.auto && layout.contain && layout.shape !== "line");
}

export function isPlacementContained(layout?: WidgetLayout, item?: Placement): boolean {
  return layout ? isLayoutContained(layout) : !!item?.contain;
}

export function clipsLayout(layout: WidgetLayout): boolean {
  return !layout.auto && (layout.crop || isLayoutContained(layout));
}

export function resizeLayout(layout: WidgetLayout, size: Video): WidgetLayout {
  if (lineEdge(size)) return { ...layout, shape: "line", size, crop: false };
  return { ...layout, shape: "frame", size, frameSize: size };
}
