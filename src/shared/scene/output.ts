import type { Video } from "../geometry/obs-geometry.js";
import { autoFramePads } from "../widget/frame-padding.js";
import { type CanvasWidget, isDecorTrack } from "../widget/schema.js";
import { type Box, custom, H, type Placement, type Project, sourceKey, W } from "./scene.js";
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
    batches.set(key, group);
  }

  return batches;
}

export function fitWidget(widget: CanvasWidget, box: Box, video: Video): void {
  const [left, top, width, height] = box;

  for (const layer of widget.layers) {
    const points = isDecorTrack(layer) ? layer.points : layer.clipPath;

    const masks = isDecorTrack(layer)
      ? layer.effects.flatMap((e) => e.textures?.cutouts?.flatMap((c) => c.points) ?? [])
      : (layer.cutouts?.flatMap((c) => c.points) ?? []);
    for (const point of [...(points ?? []), ...masks]) {
      point[0] = (point[0] * video.width - left) / width;
      point[1] = (point[1] * video.height - top) / height;
    }
  }
}

export function sourcePads(config: CanvasWidget, width: number, height: number, scale: number) {
  const tracks = config.layers.filter(isDecorTrack);
  const pads = autoFramePads({ tracks }, width / scale, height / scale).map((pad) =>
    Math.ceil(pad * scale),
  ) as Box;

  // A negative particle inset extends the clip beyond the OBS source, even without a track.
  for (const layer of config.layers) {
    if (isDecorTrack(layer) || !layer.clipPath) continue;
    for (const [x, y] of layer.clipPath) {
      pads[0] = Math.max(pads[0], Math.ceil(-y * height - 1e-7));
      pads[1] = Math.max(pads[1], Math.ceil((x - 1) * width - 1e-7));
      pads[2] = Math.max(pads[2], Math.ceil((y - 1) * height - 1e-7));
      pads[3] = Math.max(pads[3], Math.ceil(-x * width - 1e-7));
    }
  }

  return pads;
}

export function outputFrame(batch: OutputBatch, video: Video, crop: boolean) {
  const target = batch.items[0]?.target;
  const config = widget(
    batch.items.filter((item) => !item.hidden),
    batch.styles,
    video,
  );
  const scale = Math.min(video.width / W, video.height / H);
  const box: Box = [0, 0, video.width, video.height];

  if (crop && target && target.id !== "screen") {
    const [x, y, w, h] = target.box;
    const width = Math.max(1, Math.round((w * video.width) / W));
    const height = Math.max(1, Math.round((h * video.height) / H));
    const left = Math.round((x * video.width) / W);
    const top = Math.round((y * video.height) / H);

    fitWidget(config, [left, top, width, height], video);
    const [t, r, b, l] = sourcePads(config, width, height, scale);

    box[0] = left - l;
    box[1] = top - t;
    box[2] = width + l + r;
    box[3] = height + t + b;
    fitWidget(config, [-l, -t, box[2], box[3]], { width, height });
  }

  config.referenceSize = { w: box[2] / scale, h: box[3] / scale };
  return { config, box };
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
