import type { Video } from "../geometry/obs-geometry.js";
import { autoFramePads, expandPads } from "../widget/frame-padding.js";
import {
  type CanvasLayer,
  type CanvasWidget,
  type DecorEffect,
  type FramePads,
  isDecorTrack,
  type PathPoint,
} from "../widget/schema.js";
import {
  type Box,
  custom,
  H,
  hiddenSourceKey,
  isItemHidden,
  type Placement,
  type Project,
  type Source,
  sourceKey,
  W,
} from "./scene.js";
import { widget } from "./widget.js";

export interface OutputBatch extends Project {
  key: string;
  level: number;
}

export function batchKey(item: Placement): string {
  const { target, level } = item;
  const relative = target.id !== "screen" && (!custom(target) || target.input);
  const depth = item.layerAnchor ?? (relative ? level - target.z : "front");

  return JSON.stringify([sourceKey(target), depth]);
}

export function batchesFor(project: Project): Map<string, OutputBatch> {
  const batches = new Map<string, OutputBatch>();

  for (const item of project.items) {
    const style = project.styles[item.style];
    if (!style) continue;

    const key = batchKey(item);
    const group: OutputBatch = batches.get(key) ?? {
      key,
      level: item.level,
      items: [],
      styles: {},
    };

    group.items.push(item);
    group.styles[item.style] = style;

    if (project.hiddenScenes?.includes(item.scene) && !group.hiddenScenes?.includes(item.scene))
      group.hiddenScenes = [...(group.hiddenScenes ?? []), item.scene];

    const srcKey = hiddenSourceKey(item.scene, item.target);
    if (project.hiddenSources?.includes(srcKey) && !group.hiddenSources?.includes(srcKey))
      group.hiddenSources = [...(group.hiddenSources ?? []), srcKey];

    batches.set(key, group);
  }

  return batches;
}

export function fitWidget(widget: CanvasWidget, box: Box, video: Video): void {
  const [left, top, width, height] = box;

  function project(point: PathPoint) {
    point[0] = (point[0] * video.width - left) / width;
    point[1] = (point[1] * video.height - top) / height;
  }

  for (const layer of widget.layers) {
    // Auto trim and OBS cropping both replace the basis of normalized coordinates.
    if (layer.pixelFrame) layer.pixelFrame = { width, height };
    if (layer.rotationFrame) {
      layer.rotationFrame.aspect = width / height;
      project(layer.rotationFrame.center);
    }

    fitLayerPoints(layer, project);
  }
}

function fitLayerPoints(layer: CanvasLayer, project: (point: PathPoint) => void) {
  const points = isDecorTrack(layer) ? layer.points : layer.clipPath;
  points?.forEach(project);

  const masks = isDecorTrack(layer)
    ? layer.effects.flatMap((effect) =>
        effect.type === "textures" ? (effect.textures?.cutouts ?? []) : [],
      )
    : (layer.cutouts ?? []);
  for (const cut of masks) {
    cut.points.forEach(project);
    if (cut.pivot) project(cut.pivot.center);
  }
}

export function sourcePads(
  config: Pick<CanvasWidget, "layers">,
  width: number,
  height: number,
  scale: number,
): FramePads {
  const tracks = config.layers.filter(isDecorTrack);
  const pads = autoFramePads({ tracks }, width / scale, height / scale).map((pad) =>
    Math.ceil(pad * scale),
  ) as FramePads;

  // A negative particle inset extends the clip beyond the OBS source, even without a track.
  for (const layer of config.layers) {
    if (isDecorTrack(layer) || !layer.clipPath) continue;
    for (const [x, y] of layer.clipPath) {
      expandPads(pads, x * width, y * height, x * width, y * height, width, height);
    }
  }

  return pads;
}

function measureEffect(effect: DecorEffect): DecorEffect {
  const parts = effect.segmentOverrides;
  if (!parts || !Object.values(parts).some((part) => part.visible === false))
    return effect.visible === false ? { ...effect, visible: true } : effect;

  const overrides = Object.fromEntries(
    Object.entries(parts).map(([i, part]) => [
      i,
      part.visible === false ? { ...part, visible: true } : part,
    ]),
  );
  return { ...effect, visible: true, segmentOverrides: overrides };
}

function measureLayer(layer: CanvasLayer): CanvasLayer {
  return isDecorTrack(layer)
    ? { ...layer, visible: true, effects: layer.effects.map(measureEffect) }
    : layer;
}

function cropToTarget(config: CanvasWidget, target: Source, video: Video, scale: number): Box {
  const [x, y, w, h] = target.box;
  const width = Math.max(1, Math.round((w * video.width) / W));
  const height = Math.max(1, Math.round((h * video.height) / H));
  const left = Math.round((x * video.width) / W);
  const top = Math.round((y * video.height) / H);
  fitWidget(config, [left, top, width, height], video);

  // Reserve hidden layers and segments to keep OBS bounds stable.
  const layers = config.layers.map(measureLayer);
  const [t, r, b, l] = sourcePads({ layers }, width, height, scale);
  const box: Box = [left - l, top - t, width + l + r, height + t + b];
  fitWidget(config, [-l, -t, box[2], box[3]], { width, height });
  return box;
}

export function outputFrame(batch: OutputBatch, video: Video, crop: boolean, publishedBox?: Box) {
  const target = batch.items[0]?.target;
  const local = crop && target && target.id !== "screen";
  const visible = batch.items.filter((item) => !isItemHidden(item, batch));
  const saved = publishedBox && publishedBox[2] > 0 && publishedBox[3] > 0;
  const config = widget(local && !saved ? batch.items : visible, batch.styles, video);
  const scale = Math.min(video.width / W, video.height / H);
  let box: Box = [0, 0, video.width, video.height];

  if (saved) {
    // Paths are in scene coordinates, even when OBS has moved a full-scene source.
    box = publishedBox;
    fitWidget(config, box, video);
  } else if (local) {
    box = cropToTarget(config, target, video, scale);
    if (visible.length !== batch.items.length) {
      const ids = new Set(visible.map((item) => item.id));
      config.layers = config.layers.filter((layer) => ids.has(layer.id));
    }
  }

  config.referenceSize = { w: box[2] / scale, h: box[3] / scale };
  return { config, box };
}

export function publicationFrame(batch: OutputBatch, video: Video, crop: boolean, previous?: Box) {
  // Only cropped attachments are repositioned by the publisher. A scene-wide
  // source keeps its OBS offset, but takes the new video dimensions.
  const full = !crop || batch.items[0]?.target.id === "screen";
  const box: Box | undefined =
    full && previous && (previous[0] || previous[1])
      ? [previous[0], previous[1], video.width, video.height]
      : undefined;
  return outputFrame(batch, video, crop, box);
}

// A local widget has identical pixels when only its target's origin changes.
export function translatedBox(
  before: OutputBatch,
  after: OutputBatch,
  box: Box,
  video: Video,
): Box | undefined {
  const old = before.items[0]?.target;
  const target = after.items[0]?.target;
  if (!old || !target || target.id === "screen" || old.id !== target.id) return;

  const [x, y, w, h] = old.box;
  const [left, top, width, height] = target.box;
  if (w !== width || h !== height || before.items.length !== after.items.length) return;

  const aligned = after.items.map((item) => ({
    ...item,
    target: { ...item.target, box: old.box },
  }));
  if (JSON.stringify({ ...after, items: aligned }) !== JSON.stringify(before)) return;

  const dx = Math.round((left * video.width) / W) - Math.round((x * video.width) / W);
  const dy = Math.round((top * video.height) / H) - Math.round((y * video.height) / H);
  return [box[0] + dx, box[1] + dy, box[2], box[3]];
}
