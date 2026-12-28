import { DECORATION_VERSION } from "../decoration-format.js";
import { contourGeometry } from "../geometry/contour.js";
import { cutoutMasks } from "../geometry/cutouts.js";
import type { Video } from "../geometry/obs-geometry.js";
import { pointPosition } from "../geometry/point-shape.js";
import { rotationPivot } from "../widget/layer-rotation.js";
import { pointStrandAngle, resolveLightMounting } from "../widget/light-mounting.js";
import { pointNeon } from "../widget/neon.js";
import type {
  CanvasLayer,
  CanvasWidget,
  DecorEffect,
  PathPoint,
  Point2D,
} from "../widget/schema.js";
import { intervals } from "../zones/dividers.js";
import { ruler, zoneRuns } from "../zones/zones.js";
import {
  closedPath,
  H,
  isEmptyShape,
  isWeather,
  outline,
  type Placement,
  pathOf,
  type Source,
  type Style,
  sides,
  sourceKey,
  supportsZones,
  usesParticleInsets,
  W,
} from "./scene.js";

function sideIndex(item: Placement): number {
  return item.points || item.edge === "Around" ? -1 : sides.indexOf(item.edge);
}

function layerMasks(item: Placement, size?: Video) {
  return item.cutouts?.length ? cutoutMasks(item, size ?? { width: W, height: H }) : undefined;
}

function renderEffect(item: Placement, style: Style, size?: Video) {
  const effect = { ...style.effect, id: item.id };
  if (effect.type === "textures" && effect.textures) {
    effect.textures = {
      ...effect.textures,
      cutouts: layerMasks(item, size),
    };
    return effect;
  }

  const local = effect.segmentOverrides;
  if (style.dividers || !local || !supportsZones(style) || item.points) return effect;

  const edge = sideIndex(item);
  const stride = item.target.shape === "round" ? 12 : 1;
  const overrides: NonNullable<DecorEffect["segmentOverrides"]> = {};

  for (let i = 0; i < (edge < 0 ? 4 : 1) * stride; i++) {
    const patch = local[edge < 0 ? Math.floor(i / stride) : edge];
    if (patch) overrides[i] = patch;
  }

  return { ...effect, segmentOverrides: overrides };
}

function assignRuns(
  effect: DecorEffect,
  item: Placement,
  style: Style,
  path: Point2D[],
  size?: Video,
  indices?: number[],
) {
  if (indices && (item.curves || item.rounding || item.corners)) {
    effect.curveGroups = indices;
  }

  if (style.dividers) {
    const video = size ?? { width: W, height: H };
    const measure = ruler(path, closedPath(item), video);
    const items = intervals(style.dividers).map((z) => ({
      start: z.start * measure.total,
      length: z.length * measure.total,
    }));
    effect.zoneRuns = zoneRuns(measure, items);
  }
}

function pointLayer(item: Placement, effect: DecorEffect): CanvasLayer | undefined {
  if (!item.pointShape) return;
  const [px, py] = pointPosition(item.target.box, item.pointShape);
  if (effect.type === "icicles") effect.itemCount = 1;
  if (effect.type === "garland") {
    effect.sag = 0;
    effect.wireShape = "straight";
    effect.wireStyle = "none";
    effect.itemCount = 1;
    if (effect.kind !== "tinsel") {
      effect.mounting = resolveLightMounting(effect);
      if (effect.mounting === "hanging") {
        effect.fringeMix = "bulb";
        effect.blinkAngle = pointStrandAngle(effect);
        effect.jitter = 0;
      } else {
        effect.shapeMode = "seq";
        effect.colorMode = "seq";
      }
    }
  }

  if (effect.neon) effect.neon = pointNeon(effect.neon);
  return { id: item.id, kind: "path", points: [[px / W, py / H]], effects: [effect] };
}

export function layer(item: Placement, style: Style, size?: Video): CanvasLayer {
  const result = buildLayer(item, style, size);
  if (item.pixelCanvas) {
    const { width, height } = size ?? item.pixelCanvas;
    result.pixelFrame = { width, height };
  } else if (item.rotation || item.cutouts?.some((cut) => !cut.hidden && cut.rotation)) {
    const frame = size ?? { width: W, height: H };
    result.rotationFrame = { ...rotationPivot(item, frame), aspect: frame.width / frame.height };
  }

  return result;
}

function buildLayer(item: Placement, style: Style, size?: Video): CanvasLayer {
  const id = item.id;

  if (isWeather(style.kind)) {
    const { pixelFrame: _pixel, rotationFrame: _rotation, ...weather } = style.weather;
    return {
      ...weather,
      id,
      cutouts: layerMasks(item, size),
      clipPath: (usesParticleInsets(item, style.kind) ? outline(item) : pathOf(item)).map(
        ([x, y]) => [x / W, y / H],
      ),
    };
  }

  const effect = renderEffect(item, style, size);
  const point = pointLayer(item, effect);
  if (point) return point;
  const contour = item.points
    ? contourGeometry(
        item.points,
        closedPath(item),
        item.rounding ?? 0,
        item.aspect ?? 1,
        item.corners,
        item.curves,
      )
    : undefined;
  const split =
    !style.dividers && contour && effect.segmentOverrides && (item.rounding || item.corners)
      ? contour
      : undefined;
  if (split && effect.segmentOverrides) {
    const overrides = effect.segmentOverrides;
    effect.segmentOverrides = Object.fromEntries(
      split.indices.flatMap((index, i) => {
        const patch = overrides[index];
        return patch ? [[i, patch]] : [];
      }),
    );
  }

  const path = contour?.points ?? pathOf(item);
  assignRuns(effect, item, style, path, size, contour?.indices);
  const points: PathPoint[] = path.map(([x, y]) => [x / W, y / H, 1]);

  return {
    id,
    kind: "path",
    points,
    editableContour: style.kind === "lights",
    closed: closedPath(item),
    effects: [effect],
  };
}

export function widget(
  items: Placement[],
  styles: Record<string, Style>,
  size?: Video,
  buildLayer: typeof layer = layer,
): CanvasWidget {
  return {
    schemaVersion: DECORATION_VERSION,
    id: "studio",
    type: "canvas",
    layers: items
      .filter((p) => !isEmptyShape(p) && Boolean(styles[p.style]))
      .map((p) => buildLayer(p, styles[p.style] as Style, size)),
  };
}

function visibleDecoration(item: Placement): boolean {
  return !item.hidden && !isEmptyShape(item);
}

export function visibleByLevel(items: Placement[]): Map<number, Placement[]> {
  const out = new Map<number, Placement[]>();

  for (const item of items) {
    if (!visibleDecoration(item)) continue;

    const list = out.get(item.level) ?? [];
    list.push(item);
    out.set(item.level, list);
  }

  return out;
}

export function exportItems(items: Placement[], source?: Source): Placement[] {
  return items
    .filter(
      (item) =>
        visibleDecoration(item) && (!source || sourceKey(item.target) === sourceKey(source)),
    )
    .sort((a, b) => a.level - b.level);
}
