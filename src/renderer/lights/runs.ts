import {
  type EffectParams,
  lightMountLength,
  lightSectionParams,
  ownsMounting,
  type Point2D,
  sectionLightMounting,
} from "../../shared/index.js";
import type { Part } from "../../shared/zones/geometry.js";
import {
  assetsOf,
  buildItemPool,
  num,
  type PickStates,
  type PoolItem,
  paletteOf,
  type RenderContext,
} from "../math.js";
import type { FringeContext } from "./strands.js";

export function curveYBounds(curve: readonly Point2D[]): { minY: number; maxY: number } {
  let minY = Infinity;
  let maxY = -Infinity;

  for (const [, cy] of curve) {
    if (cy < minY) minY = cy;
    if (cy > maxY) maxY = cy;
  }

  return { minY, maxY };
}

export function buildGarlandPool(rc: RenderContext, layer: EffectParams): PoolItem[] {
  const imgs = assetsOf(rc.images, layer);
  const shapes = Array.isArray(layer.bulbShapes)
    ? layer.bulbShapes
    : imgs.length
      ? []
      : [layer.bulbShape || "classic"];
  const rawAssets = Array.isArray(layer.assets) ? layer.assets : layer.asset ? [layer.asset] : [];

  return buildItemPool(shapes, rawAssets, layer.poolOrder, rc.images, "classic");
}

export interface FrameBulbRun {
  shown: boolean;
  fringe?: boolean;
  context: FringeContext;
  states: PickStates;
}

export function newPickStates(): PickStates {
  return { color: { prev: -1 }, pool: { prev: -1 } };
}

function localBulbStyle(
  fc: FringeContext,
  layer: EffectParams,
  local: EffectParams,
): FringeContext {
  const colorMode = layer.colorMode || "seq";
  const shapeMode = layer.shapeMode || colorMode;
  const ownPool = local.bulbShapes || local.assets || local.poolOrder;

  return {
    ...fc,
    layer,
    bulbSize: num(layer.size, 18, 2, 120),
    glow: num(layer.glow, 85, 0, 200),
    palette: local.colors ? paletteOf(layer, "#ffd686") : fc.palette,
    pool: ownPool ? buildGarlandPool(fc.rc, layer) : fc.pool,
    colorMode,
    shapeMode,
  };
}

function sectionContext(fc: FringeContext, { local, curve }: Part, refH: number) {
  if (!local) return { context: fc };

  const layer = lightSectionParams(fc.layer, { ...local, itemCount: undefined });
  const context = localBulbStyle(fc, layer, local);
  context.mounting = sectionLightMounting(fc.mounting, local);
  context.fLen = lightMountLength(layer, context.mounting, context.bulbSize, refH);

  const fringe = ownsMounting(local) ? context.fLen > 0.5 : undefined;
  if (fringe) {
    const { minY, maxY } = curveYBounds(curve);
    context.minCurveY = minY;
    context.maxCurveY = maxY;
  }

  return { context, fringe };
}

export function buildFrameBulbRuns(fc: FringeContext, parts: Part[], refH: number): FrameBulbRun[] {
  const states = new Map<string, PickStates>();
  return parts.map((part) => {
    const { context, fringe } = sectionContext(fc, part, refH);
    const { colors, colorMode, bulbShapes, assets, poolOrder, shapeMode } = context.layer;
    const id = JSON.stringify([colors, colorMode, bulbShapes, assets, poolOrder, shapeMode]);
    const picks = states.get(id) ?? newPickStates();
    states.set(id, picks);
    return { shown: part.style.visible !== false, context, fringe, states: picks };
  });
}
