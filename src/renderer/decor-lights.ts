import type { DecorEffect } from "../shared/index.js";
import {
  buildWire,
  curveLength,
  distribute,
  type EffectParams,
  type LightMounting,
  lightMountLength,
  type Point2D,
  resolveLightMounting,
  strandDirection,
} from "../shared/index.js";

import { drawLight } from "./bulb-sprites.js";
import { pointsKey } from "./effect-cache.js";
import { frameRuns, garlandBulbLayout } from "./frame-runs.js";
import { blinkAlpha } from "./light-motion.js";
import { bulbOrientationAngle, contourWinding } from "./light-orientation.js";
import {
  buildFrameBulbRuns,
  buildGarlandPool,
  curveYBounds,
  type FrameBulbRun,
  type GarlandFrameSide,
  newPickStates,
} from "./light-runs.js";
import {
  BULB_SIZE_JITTER_RATIO,
  BULB_SWAY_BASE_RAD,
  BULB_SWAY_JITTER_RAD,
  drawFringeStrand,
  type FringeContext,
} from "./light-strands.js";
import { drawWire } from "./light-wire.js";
import {
  noise,
  num,
  type PickStates,
  type PoolItem,
  paletteOf,
  pickIndex,
  type RenderContext,
  type SmoothCurve,
  shapeCurve,
} from "./math.js";
import { zonePlan } from "./zone-plan.js";

function sectionPick(
  fc: FringeContext,
  style: FringeContext,
  side: FrameBulbRun | undefined,
  globalIdx: number,
  baseColorIndex: number,
  basePoolIndex: number,
) {
  const { palette, pool, colorMode, shapeMode } = style;
  const { seed } = fc;

  const localColor =
    side &&
    (colorMode !== fc.colorMode ||
      palette.length !== fc.palette.length ||
      palette.some((c, i) => c !== fc.palette[i]));
  const localPool = side && (pool.length !== fc.pool.length || shapeMode !== fc.shapeMode);
  const colorIndex = localColor
    ? pickIndex(globalIdx, palette.length, seed + 17, colorMode, side.states.color)
    : baseColorIndex;

  const poolIndex = localPool
    ? pickIndex(globalIdx, pool.length, seed + 53, shapeMode, side.states.pool)
    : basePoolIndex;

  return { colorIndex, poolIndex };
}

interface BulbSample {
  x: number;
  y: number;
  tangent: Point2D;
}

function drawSingleBulb(
  style: FringeContext,
  x: number,
  y: number,
  globalIdx: number,
  orientation: number,
  color: string,
  chosen: PoolItem,
): void {
  const { rc, layer, seed, jitter, bulbSize, glow } = style;
  rc.ctx.globalAlpha = blinkAlpha(
    layer,
    rc.seconds,
    globalIdx,
    seed,
    0,
    false,
    null,
    null,
    style.wavePhase,
  );

  const sScale = 1 + (noise(globalIdx * 5 + 1, seed) - 0.5) * jitter * BULB_SIZE_JITTER_RATIO;
  const sway = layer.bulbOrientation
    ? 0
    : (noise(globalIdx * 7 + 3, seed) - 0.5) * (BULB_SWAY_BASE_RAD + jitter * BULB_SWAY_JITTER_RAD);

  drawLight(
    rc,
    x,
    y,
    Math.max(2, bulbSize * sScale),
    color,
    orientation + sway,
    chosen.image,
    glow,
    chosen.shape,
  );
}

function bulbPainter(fc: FringeContext, states: PickStates, drawFringe: boolean) {
  const { seed } = fc;
  let prevStrandCols: number[] = [];
  let prevStrandPool: number[] = [];

  return ({ x, y, tangent }: BulbSample, globalIdx: number, side?: FrameBulbRun, skip = false) => {
    const style = side?.context ?? fc;
    const { layer, palette, pool } = style;

    const baseColorIndex = pickIndex(
      globalIdx,
      fc.palette.length,
      seed + 17,
      fc.colorMode,
      states.color,
    );

    const basePoolIndex = pickIndex(
      globalIdx,
      fc.pool.length,
      seed + 53,
      fc.shapeMode,
      states.pool,
    );

    if (skip || side?.shown === false) return;

    const { colorIndex, poolIndex } = sectionPick(
      fc,
      style,
      side,
      globalIdx,
      baseColorIndex,
      basePoolIndex,
    );

    const color = palette[colorIndex] ?? "#ffd686";
    const chosen = pool[poolIndex] ?? { shape: "classic", image: null };

    const mounted = side?.fringe ?? drawFringe;

    const orientation = bulbOrientationAngle(
      layer.bulbOrientation ?? (mounted && strandDirection(layer) === "up" ? "up" : "down"),
      tangent,
      fc.winding,
      globalIdx,
      seed,
    );

    if (mounted) {
      const next = drawFringeStrand(
        style,
        x,
        y,
        orientation,
        globalIdx,
        color,
        chosen,
        prevStrandCols,
        prevStrandPool,
      );

      prevStrandCols = next.cols;
      prevStrandPool = next.pool;
      return;
    }

    drawSingleBulb(style, x, y, globalIdx, orientation, color, chosen);
  };
}

function drawGarlandBulbs(
  fc: FringeContext,
  curve: SmoothCurve,
  layout: { step: number; offset: number },
  itemOffset: number,
  drawFringe: boolean,
  pickStates: PickStates | null,
  frame?: readonly FrameBulbRun[],
): number {
  const paint = bulbPainter(fc, pickStates ?? newPickStates(), drawFringe);
  const { step, offset } = layout;

  let countOut = 0;

  distribute(curve, step, offset, (x, y, dx, dy, i) => {
    const distance = offset + step * i;
    if (offset === 0 && distance >= (frame?.at(-1)?.end ?? Infinity) - 1e-6) return;

    const side = frame?.find((run) => distance < run.end) ?? frame?.at(-1);
    countOut = i + 1;
    paint({ x, y, tangent: [dx, dy] }, itemOffset + i, side, side?.count !== undefined);
  });

  for (const side of frame ?? []) {
    if (!side.shown || !side.count || side.end <= side.start) continue;

    const gap = (side.end - side.start) / side.count;
    const sectionOffset = itemOffset + Math.max(0, Math.ceil((side.start - offset) / step));
    const paintSection = bulbPainter(side.context, newPickStates(), drawFringe);

    distribute(side.curve, gap, gap * 0.5, (x, y, dx, dy, i) =>
      paintSection({ x, y, tangent: [dx, dy] }, sectionOffset + i, side),
    );
  }

  return countOut;
}

function paintFrameWire(
  ctx: CanvasRenderingContext2D,
  curve: SmoothCurve,
  layer: EffectParams,
  seed: number,
  runs?: Point2D[][],
  frame?: readonly GarlandFrameSide[],
) {
  if (!runs || !frame?.some((side) => !side.shown)) {
    drawWire(ctx, curve, layer, seed);
    return;
  }

  runs.forEach((run, index) => {
    if (frame[index]?.shown) drawWire(ctx, run, layer, seed);
  });
}

function wireSections(
  pts: SmoothCurve,
  interval: number,
  sag: number,
  spans?: number,
  contourRuns?: readonly Point2D[][],
) {
  return (contourRuns ?? pts.slice(1).map((end, i) => [pts[i] ?? end, end])).map((run) =>
    buildWire(run, interval, sag, spans),
  );
}

function garlandContext(
  rc: RenderContext,
  layer: EffectParams,
  points: SmoothCurve,
  curve: SmoothCurve,
  seed: number,
  mounting: LightMounting,
  fLen: number,
  bulbSize: number,
): FringeContext {
  const colorMode = layer.colorMode || "seq";
  const { minY, maxY } = curveYBounds(curve);

  return {
    rc,
    layer,
    seed,
    mounting,
    fLen,
    bulbSize,
    winding: contourWinding(points),
    jitter: num(layer.jitter, 0, 0, 100) / 100,
    glow: num(layer.glow, 85, 0, 200),
    palette: paletteOf(layer, fLen > 0.5 ? "#e1edff" : "#ffd686"),
    pool: buildGarlandPool(rc, layer),
    colorMode,
    shapeMode: layer.shapeMode || colorMode,
    minCurveY: minY,
    maxCurveY: maxY,
  };
}

export function drawGarland(
  rc: RenderContext,
  layer: EffectParams,
  pts: SmoothCurve,
  fringe: boolean,
  seed: number,
  itemOffset = 0,
  forcedSlots = 0,
  refH = rc.height,
  pickStates: PickStates | null = null,
  frame?: readonly GarlandFrameSide[],
  contourRuns?: readonly Point2D[][],
): number {
  const size = num(layer.size, 18, 2, 120);
  const mounting = resolveLightMounting(layer, fringe);
  const fLen = lightMountLength(layer, mounting, size, refH, fringe);
  const useFringe = fLen > 0.5;

  const spacing = num(layer.spacing, useFringe ? 30 : 42, 4, 4000);

  const interval = num(layer.interval, 260, 10, 6000);
  const sag = num(layer.sag, useFringe ? 0 : 16, 0, 200);
  const wShape = layer.wireShape || (layer.wireStyle === "wave" ? "wave" : "straight");
  const key = `${seed}|${pointsKey(pts)}|${Number(!!pts._smooth)}|${interval}|${sag}|${layer.spansCount ?? ""}|${wShape}|${spacing}|${forcedSlots}|${Number(!!frame)}|${contourRuns ? contourRuns.map((run) => run.length).join(",") : ""}`;

  const { curve, frameCurves, layout } = rc.cache.effects.wire(key, () => {
    const base = buildWire(pts, interval, sag, layer.spansCount, !!pts._smooth);
    const curve = shapeCurve(base, wShape, seed, 1);
    const frameCurves =
      frame &&
      frameRuns(
        curve,
        wireSections(pts, interval, sag, layer.spansCount, contourRuns),
        wShape !== "straight",
      );

    const layout = garlandBulbLayout(
      curveLength(curve),
      spacing,
      forcedSlots,
      contourRuns ? frameCurves : undefined,
    );

    return { curve, frameCurves, layout };
  });

  paintFrameWire(rc.ctx, curve, layer, seed, frameCurves, frame);

  const isVertical =
    !layer.mounting &&
    !contourRuns &&
    pts.length === 2 &&
    pts[0] &&
    pts[1] &&
    Math.abs(pts[1][0] - pts[0][0]) < 1;

  const fc = garlandContext(rc, layer, pts, curve, seed, mounting, fLen, size);
  const bulbRuns =
    frameCurves && frame ? buildFrameBulbRuns(fc, frameCurves, frame, refH) : undefined;
  return drawGarlandBulbs(
    fc,
    curve,
    layout,
    itemOffset,
    useFringe && !isVertical,
    pickStates,
    bulbRuns,
  );
}

export function drawZonedLights(
  rc: RenderContext,
  layer: DecorEffect,
  runs: Point2D[][],
  closed: boolean,
  seed: number,
  refH: number,
) {
  const key = JSON.stringify([
    layer.id,
    closed,
    runs.length,
    runs[0]?.[0],
    refH,
    seed,
    runs.map((run) => curveLength(run)),
  ]);
  const plan = rc.cache.effects.contour(key, () => zonePlan(runs, layer, seed, closed));
  for (const wire of plan.wires) drawWire(rc.ctx, wire.curve, wire.style, seed);
  const mounting = resolveLightMounting(layer);
  const size = num(layer.size, 18, 2, 120);
  const length = lightMountLength(layer, mounting, size, refH);
  const fc = garlandContext(rc, layer, plan.curve, plan.curve, seed, mounting, length, size);
  const sides = plan.parts.map(({ local, style }) => ({
    shown: style.visible !== false,
    allowFringe: true,
    override: local && { ...local, itemCount: undefined },
  }));
  const sections = buildFrameBulbRuns(
    fc,
    plan.parts.map((p) => p.curve),
    sides,
    refH,
  );
  const states = new Map<string, PickStates>();
  for (const side of sections) {
    const { layer: style } = side.context;
    const id = JSON.stringify([
      style.colors,
      style.colorMode,
      style.bulbShapes,
      style.assets,
      style.poolOrder,
      style.shapeMode,
    ]);
    const state = states.get(id) ?? newPickStates();
    states.set(id, state);
    side.states = state;
  }

  const paint = bulbPainter(fc, newPickStates(), length > 0.5);
  plan.slots.forEach(({ part, phase, x, y, dx, dy }, i) => {
    const side = sections[part];
    if (!side) return;
    side.context.wavePhase = phase;
    paint({ x, y, tangent: [dx, dy] }, i, side);
  });
}
