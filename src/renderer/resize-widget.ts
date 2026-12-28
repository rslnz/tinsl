import { add, diff } from "../shared/geometry/bezier.js";
import { changeVectorAspect } from "../shared/geometry/transform-path.js";
import type { CutoutMask } from "../shared/widget/cutouts.js";
import {
  type CanvasLayer,
  isDecorTrack,
  type PathPoint,
  type Point2D,
  type WidgetConfig,
} from "../shared/widget/schema.js";
import { resolvePads } from "./layer-frame.js";

type Rotation = NonNullable<CanvasLayer["rotationFrame"]>;
type Projection = (point: Point2D) => Point2D;

function projection(
  { angle, center }: Pick<Rotation, "center" | "angle">,
  before: number,
  after: number,
  destination = center,
): Projection {
  const radians = (angle * Math.PI) / 180;
  const c = Math.cos(radians);
  const s = Math.sin(radians);
  return (p) => add(destination, changeVectorAspect(diff(p, center), before, after, c, s));
}

function resizeLayer(layer: CanvasLayer, frame: Rotation, aspect: number): CanvasLayer {
  const project = projection(frame, frame.aspect, aspect);
  // A cutout's center follows the parent, but its axes can rotate independently.
  function mapMask(mask: CutoutMask) {
    const pivot = mask.pivot;
    const convert = pivot
      ? projection(pivot, frame.aspect, aspect, project(pivot.center))
      : project;
    return { ...mask, points: mask.points.map(convert) };
  }

  if (!isDecorTrack(layer)) {
    return {
      ...layer,
      clipPath: layer.clipPath?.map(project),
      cutouts: layer.cutouts?.map(mapMask),
    };
  }

  const points = layer.points?.map(([x, y, sharp]): PathPoint => {
    const point = project([x, y]);
    return sharp === undefined ? point : [...point, sharp];
  });
  const effects = layer.effects.map((effect) => {
    if (effect.type !== "textures" || !effect.textures?.cutouts) return effect;
    const cutouts = effect.textures.cutouts.map(mapMask);
    return { ...effect, textures: { ...effect.textures, cutouts } };
  });
  return { ...layer, points, effects };
}

// Always project the original export, never the result of a previous resize.
export function resizeWidget(widget: WidgetConfig, width: number, height: number): WidgetConfig {
  const [top, right, bottom, left] = resolvePads(widget.pads, width, height);
  const aspect = Math.max(1, width - left - right) / Math.max(1, height - top - bottom);
  let layers: CanvasLayer[] | undefined;
  widget.layers.forEach((layer, index) => {
    const frame = layer.rotationFrame;
    if (!frame || layer.pixelFrame || Math.abs(frame.aspect - aspect) < 1e-10) return;
    layers ??= widget.layers.slice();
    layers[index] = resizeLayer(layer, frame, aspect);
  });

  return layers ? { ...widget, layers } : widget;
}
