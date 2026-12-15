import { autoFramePads } from "./frame-padding.js";
import { contourSections } from "./geometry.js";
import type { Video } from "./obs-geometry.js";
import {
  type Box,
  exportItems,
  isWeather,
  type Kind,
  type Placement,
  type Project,
  screen,
  widget,
} from "./scene.js";
import { fitWidget } from "./scene-output.js";
import { type CanvasWidget, type FramePads, isDecorTrack } from "./widget-schema.js";
import { styledRuns } from "./zones.js";

export interface StandaloneFrame extends Video {
  pads: FramePads;
  trim?: { box: Box; size: Video };
}

export function lineEdge(size?: Video): LineEdge {
  if (size?.height === 1) return "Top";
  if (size?.width === 1) return "Left";
}

export type LineEdge = "Top" | "Left" | undefined;

export function supportsLine(kind: Kind, line: LineEdge): boolean {
  if (!line) return true;
  if (isWeather(kind)) return false;

  return line === "Top" || (kind !== "icicles" && kind !== "cap");
}

export function onLine(item: Placement, size?: Video): Placement {
  const edge = lineEdge(size);
  if (!edge || item.target.id !== screen.id) return item;

  return {
    ...item,
    target: screen,
    points: undefined,
    closed: undefined,
    edge,
    offset: 0,
    insets: undefined,
  };
}

function contentBounds(config: CanvasWidget, size: Video): Box | undefined {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;

  for (const layer of config.layers) {
    const points = visiblePoints(layer);
    if (points?.length === 0) continue;
    if (!points?.length) return;

    // Normalizing and rescaling a whole-pixel coordinate can introduce fractional noise.
    for (const [x, y] of points) {
      left = Math.min(left, Math.floor(x * size.width + 1e-7));
      right = Math.max(right, Math.ceil(x * size.width - 1e-7));
      top = Math.min(top, Math.floor(y * size.height + 1e-7));
      bottom = Math.max(bottom, Math.ceil(y * size.height - 1e-7));
    }
  }

  if (!Number.isFinite(left)) return;

  return [left, top, Math.max(1, right - left), Math.max(1, bottom - top)];
}

export function framedWidget(
  items: Placement[],
  styles: Project["styles"],
  frame?: StandaloneFrame,
): CanvasWidget {
  const size =
    frame &&
    (frame.trim?.size ?? {
      width: frame.width - frame.pads[1] - frame.pads[3],
      height: frame.height - frame.pads[0] - frame.pads[2],
    });
  const config = widget(items, styles, size);
  if (frame?.trim) fitWidget(config, frame.trim.box, frame.trim.size);

  return config;
}

export function standaloneFrame(
  size: Video,
  items: Placement[],
  styles: Project["styles"],
  crop = false,
  auto = false,
): StandaloneFrame {
  if (crop && !auto) return { ...size, pads: [0, 0, 0, 0] };

  const config = widget(exportItems(items), styles, size);
  const box = auto ? contentBounds(config, size) : undefined;
  if (box) fitWidget(config, box, size);

  const width = box?.[2] ?? size.width;
  const height = box?.[3] ?? size.height;
  const tracks = config.layers.filter(isDecorTrack);
  const pads = autoFramePads({ tracks }, width, height);
  const [top, right, bottom, left] = pads;
  const frame: StandaloneFrame = {
    pads,
    width: width + left + right,
    height: height + top + bottom,
  };
  if (box) frame.trim = { box, size };

  return frame;
}

function visiblePoints(layer: CanvasWidget["layers"][number]) {
  let points = isDecorTrack(layer) ? layer.points : layer.clipPath;
  if (isDecorTrack(layer) && layer.points) {
    const effect = layer.effects[0];
    if (
      effect?.zoneRuns &&
      Object.values(effect.segmentOverrides ?? {}).some((p) => p.visible === false)
    ) {
      const runs = contourSections(layer.points, !!layer.closed, false);
      points = styledRuns(runs, effect.zoneRuns, effect.segmentOverrides).flatMap((p) =>
        p.override?.visible === false ? [] : p.curve,
      );
    }
  }

  return points;
}
