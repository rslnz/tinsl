import { contourSections } from "../geometry/geometry.js";
import type { Video } from "../geometry/obs-geometry.js";
import { fitWidget, sourcePads } from "../scene/output.js";
import type { Box, Placement, Project, Style } from "../scene/scene.js";
import { exportItems, layer, widget } from "../scene/widget.js";
import { styledRuns } from "../zones/zones.js";
import { clipsLayout, type WidgetLayout } from "./layout.js";

import { resolveLightMounting } from "./light-mounting.js";
import {
  type CanvasLayer,
  type CanvasWidget,
  type FramePads,
  isDecorTrack,
  isLightsEffect,
} from "./schema.js";

export interface StandaloneFrame extends Video {
  pads: FramePads;
  trim?: { box: Box; size: Video };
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

function trimWidget(config: CanvasWidget, box: Box, size: Video) {
  // Auto-cropping a point or horizontal line leaves only one pixel of reference height.
  for (const track of config.layers) {
    if (!isDecorTrack(track)) continue;
    for (const effect of track.effects) {
      if (!isLightsEffect(effect)) continue;
      if (
        resolveLightMounting(effect) === "hanging" ||
        Object.values(effect.segmentOverrides ?? {}).some((s) => s.mounting === "hanging")
      )
        effect.mountHeight = size.height;
    }
  }

  fitWidget(config, box, size);
}

export function framedWidget(
  items: Placement[],
  styles: Project["styles"],
  frame?: StandaloneFrame,
  video?: Video,
): CanvasWidget {
  const size =
    frame &&
    (frame.trim?.size ?? {
      width: frame.width - frame.pads[1] - frame.pads[3],
      height: frame.height - frame.pads[0] - frame.pads[2],
    });
  const config = widget(items, styles, size ?? video);
  if (frame?.trim) trimWidget(config, frame.trim.box, frame.trim.size);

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

  return measureFrame(widget(exportItems(items), styles, size), size, auto);
}

export interface StandaloneOutput {
  frame: StandaloneFrame;
  config: CanvasWidget;
}

// Placements and styles are immutable editor snapshots. A layout change
// creates a new cache. Auto trims points in place, so it always gets fresh layers.
export function prepareStandalone(layout: WidgetLayout) {
  const { size, auto } = layout;
  const clip = clipsLayout(layout);
  const cache = new WeakMap<Placement, { style: Style; layer: CanvasLayer; pads: FramePads }>();

  return function standaloneOutput(
    items: Placement[],
    styles: Project["styles"],
  ): StandaloneOutput {
    const pads: FramePads = [0, 0, 0, 0];

    function fixedLayer(item: Placement, style: Style) {
      let entry = cache.get(item);
      if (entry?.style !== style) {
        const built = layer(item, style, size);
        const margin: FramePads = clip
          ? [0, 0, 0, 0]
          : sourcePads({ layers: [built] }, size.width, size.height, 1);
        entry = { style, layer: built, pads: margin };
        cache.set(item, entry);
      }

      for (const i of [0, 1, 2, 3] as const) pads[i] = Math.max(pads[i], entry.pads[i]);
      return entry.layer;
    }

    const config = widget(exportItems(items), styles, size, auto ? layer : fixedLayer);
    const frame = auto
      ? measureFrame(config, size, true)
      : paddedFrame(size.width, size.height, pads);
    return { config, frame };
  };
}

function paddedFrame(width: number, height: number, pads: FramePads): StandaloneFrame {
  const [top, right, bottom, left] = pads;
  return { pads, width: width + left + right, height: height + top + bottom };
}

function measureFrame(config: CanvasWidget, size: Video, auto: boolean): StandaloneFrame {
  const box = auto ? contentBounds(config, size) : undefined;
  if (box) trimWidget(config, box, size);

  const width = box?.[2] ?? size.width;
  const height = box?.[3] ?? size.height;
  const pads = sourcePads(config, width, height, 1);
  const frame = paddedFrame(width, height, pads);
  if (box) frame.trim = { box, size };

  return frame;
}

function visiblePoints(layer: CanvasWidget["layers"][number]) {
  let points = isDecorTrack(layer) ? layer.points : layer.clipPath;
  if (isDecorTrack(layer) && layer.points) {
    const effect = layer.effects[0];
    if (effect && Object.values(effect.segmentOverrides ?? {}).some((p) => p.visible === false)) {
      const runs = contourSections(layer.points, !!layer.closed, false);
      points = styledRuns(runs, effect.zoneRuns, effect.segmentOverrides).flatMap((part) =>
        part.override?.visible === false ? [] : part.curve,
      );
    }
  }

  return points;
}
