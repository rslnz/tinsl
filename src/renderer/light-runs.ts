import {
  curveLength,
  type EffectParams,
  lightMountLength,
  lightSectionParams,
  ownsMounting,
  type Point2D,
  sectionLightMounting,
} from "../shared/index.js";
import type { FringeContext } from "./light-strands.js";
import {
  assetsOf,
  buildItemPool,
  num,
  type PickStates,
  type PoolItem,
  paletteOf,
  type RenderContext,
} from "./math.js";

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
  start: number;
  end: number;
  shown: boolean;
  fringe?: boolean;
  count?: number;
  curve: Point2D[];
  context: FringeContext;
  states: PickStates;
}

export interface GarlandFrameSide {
  shown: boolean;
  allowFringe?: boolean;
  override?: EffectParams;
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

function frameBulbRun(
  fc: FringeContext,
  curve: Point2D[],
  start: number,
  side: GarlandFrameSide | undefined,
  allowFringe: boolean,
  refH: number,
): FrameBulbRun {
  const run = {
    start,
    end: start + curveLength(curve),
    curve,
    shown: side?.shown ?? true,
    states: newPickStates(),
  };

  const local = side?.override;
  if (!local) return { ...run, context: fc };

  const layer = lightSectionParams(fc.layer, local);
  const context = localBulbStyle(fc, layer, local);
  context.mounting = sectionLightMounting(fc.mounting, local);
  context.fLen = lightMountLength(layer, context.mounting, context.bulbSize, refH);

  const customMounting = ownsMounting(local);
  const fringe = customMounting
    ? (allowFringe || local.mounting !== undefined) && context.fLen > 0.5
    : undefined;

  if (fringe) {
    const bounds = curveYBounds(curve);
    context.minCurveY = bounds.minY;
    context.maxCurveY = bounds.maxY;
  }

  const count =
    local.itemCount === undefined ? undefined : Math.round(num(local.itemCount, 1, 1, 400));

  return { ...run, fringe, count, context };
}

export function buildFrameBulbRuns(
  fc: FringeContext,
  curves: Point2D[][],
  sides: readonly GarlandFrameSide[],
  refH: number,
): FrameBulbRun[] {
  let offset = 0;

  return curves.map((curve, index) => {
    const side = sides[index];
    const run = frameBulbRun(fc, curve, offset, side, side?.allowFringe ?? index === 0, refH);
    offset = run.end;
    return run;
  });
}
