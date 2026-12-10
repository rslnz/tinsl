import { curveLength, distribute, type EffectParams, type Point2D } from "../shared/index.js";
import { drawLight } from "./bulb-sprites.js";
import {
  assetsOf,
  buildItemPool,
  noise,
  num,
  type PickStates,
  type PoolItem,
  paletteOf,
  pick2D,
  pickIndex,
  type RenderContext,
  type SmoothCurve,
  sampleCurve,
  shadeHex,
  shapeCurve,
  strokeCurve,
  wireCurve,
} from "./math.js";

const LEGACY_WAVE_ANGLES: Record<string, number> = {
  left: 180,
  down: 90,
  up: 270,
  diag: 45,
};

const BLINK_MODE_MAP: Record<string, string> = {
  chase: "wave",
  strobe: "wave",
  sync: "breathe",
  sparkle: "random",
};

// Blink wave & wire visual tuning constants
const WAVE_PHASE_STRAND_STEP = 0.7; // Radians per strand along a wave
const WAVE_PHASE_SPATIAL_PX = 30; // Pixels per radian for angled curtain waves
const BLINK_SHARPNESS_EXP = 2.2; // Non-linear curve from soft sine to hard square pulse
const BLINK_MAX_SHARPNESS = 24;
const FRINGE_WIRE_ALPHA_RATIO = 0.72;
const FRINGE_LENGTH_JITTER_MAX = 0.75;
const BULB_SIZE_JITTER_RATIO = 0.5;
const BULB_SWAY_BASE_RAD = 0.24;
const BULB_SWAY_JITTER_RAD = 0.22;

function evalBlinkWave(cosVal: number, th: number, smooth: number): number {
  const shifted = cosVal - th;
  if (smooth <= 0.01) return shifted >= 0 ? 1 : 0;
  const norm = shifted >= 0 ? shifted / Math.max(0.05, 1 - th) : shifted / Math.max(0.05, 1 + th);
  if (smooth >= 0.99) return 0.5 + 0.5 * norm;
  const k = 1 + (1 - smooth) ** BLINK_SHARPNESS_EXP * BLINK_MAX_SHARPNESS;
  return 0.5 + (0.5 * Math.tanh(norm * k)) / Math.tanh(k);
}

function resolveWavePhase(
  layer: EffectParams,
  strandIdx: number,
  bulbIdx: number,
  hasFringe: boolean,
  px: number | null,
  py: number | null,
): number {
  const dir = layer.blinkDir || "right";
  if (!hasFringe) {
    return dir === "left"
      ? strandIdx * WAVE_PHASE_STRAND_STEP
      : -strandIdx * WAVE_PHASE_STRAND_STEP;
  }

  if (px !== null && py !== null) {
    const deg = Number.isFinite(layer.blinkAngle)
      ? (layer.blinkAngle as number)
      : (LEGACY_WAVE_ANGLES[dir] ?? 0);
    const rad = (deg * Math.PI) / 180;
    return -((px * Math.cos(rad) + py * Math.sin(rad)) / WAVE_PHASE_SPATIAL_PX);
  }

  const phaseByDir: Record<string, number> = {
    left: strandIdx * 0.7,
    down: -bulbIdx * 0.9,
    up: bulbIdx * 0.9,
    diag: -(strandIdx + bulbIdx) * 0.7,
  };
  return phaseByDir[dir] ?? -strandIdx * 0.7;
}

export function blinkAlpha(
  layer: EffectParams,
  seconds: number,
  strandIdx: number,
  seed: number,
  bulbIdx = 0,
  hasFringe = false,
  px: number | null = null,
  py: number | null = null,
): number {
  const rawMode = layer.blinkMode || "off";
  if (rawMode === "off") return 1;

  const mode = BLINK_MODE_MAP[rawMode] ?? rawMode;
  const frequency = num(layer.cycles, 22, 1, 60) / 60;
  const depth = num(layer.depth, 56, 0, 100) / 100;
  const smooth = rawMode === "strobe" ? 0 : num(layer.blinkSmooth, 75, 0, 100) / 100;
  const duty =
    rawMode === "sparkle" || rawMode === "chase" ? 0.2 : num(layer.blinkDuty, 50, 10, 90) / 100;
  const th = Math.cos(Math.PI * duty);
  const omega = seconds * frequency * 2 * Math.PI;

  let phase = 0;
  if (mode === "wave") {
    phase = resolveWavePhase(layer, strandIdx, bulbIdx, hasFringe, px, py);
  } else if (mode === "alternate") {
    const idx = hasFringe && layer.blinkTarget === "bulb" ? strandIdx + bulbIdx : strandIdx;
    phase = Math.PI * (idx % 2);
  } else if (mode !== "breathe") {
    const idx = hasFringe && layer.blinkTarget !== "strand" ? strandIdx * 31 + bulbIdx : strandIdx;
    phase = noise(idx, seed) * Math.PI * 2;
  }

  return 1 - depth * (1 - evalBlinkWave(Math.cos(omega + phase), th, smooth));
}

function drawDoubleWire(
  ctx: CanvasRenderingContext2D,
  pts: ReturnType<typeof sampleCurve>,
  col: string,
  seed: number,
): void {
  const ph = noise(67, seed) * Math.PI * 2;
  const sep = 1.8 + noise(73, seed) * 1.1;
  for (const sgn of [-1, 1] as const) {
    const line: Point2D[] = pts.map(([x, y, nx, ny, d]) => {
      const off = sgn * sep + Math.sin(d * 0.045 + ph + (sgn > 0 ? 1.2 : 0)) * 0.55;
      return [x + nx * off, y + ny * off];
    });
    strokeCurve(ctx, line, sgn < 0 ? shadeHex(col, -16) : shadeHex(col, 14), 1.6);
  }
}

function drawBraidWire(
  ctx: CanvasRenderingContext2D,
  pts: ReturnType<typeof sampleCurve>,
  col: string,
  seed: number,
): void {
  const ph0 = noise(71, seed) * Math.PI * 2;
  const pitch = 0.16 + noise(79, seed) * 0.12;
  const amp = 2.3 + noise(83, seed) * 0.9;
  const strands: ReadonlyArray<readonly [number, string, number]> = [
    [ph0, shadeHex(col, -20), 1.7],
    [ph0 + (Math.PI * 2) / 3, col, 1.8],
    [ph0 + (Math.PI * 4) / 3, shadeHex(col, 24), 1.6],
  ];
  for (const [ph, sCol, sW] of strands) {
    const line: Point2D[] = pts.map(([x, y, nx, ny, d]) => {
      const off = Math.sin(d * pitch + ph) * amp;
      return [x + nx * off, y + ny * off];
    });
    strokeCurve(ctx, line, sCol, sW);
  }
}

export function drawWire(
  ctx: CanvasRenderingContext2D,
  curve: readonly Point2D[],
  layer: EffectParams,
  seed = 0,
): void {
  const style = layer.wireStyle || "single";
  if (style === "none") return;
  const wAlpha = num(layer.wireOpacity, 100, 0, 100) / 100;
  if (wAlpha <= 0.01) return;
  const col = layer.wireColor || "#314339";

  ctx.save();
  ctx.globalAlpha = wAlpha;
  const pts = style === "double" || style === "braid" ? sampleCurve(curve, 3) : [];
  if (style === "double" && pts.length >= 2) drawDoubleWire(ctx, pts, col, seed);
  else if (style === "braid" && pts.length >= 2) drawBraidWire(ctx, pts, col, seed);
  else strokeCurve(ctx, curve, col, 2.5);
  ctx.restore();
}

interface FringeContext {
  rc: RenderContext;
  layer: EffectParams;
  seed: number;
  fLen: number;
  bulbSize: number;
  jitter: number;
  glow: number;
  palette: readonly string[];
  pool: readonly PoolItem[];
  colorMode: string;
  shapeMode: string;
  minCurveY: number;
  maxCurveY: number;
}

function drawFringeWire(
  ctx: CanvasRenderingContext2D,
  layer: EffectParams,
  x: number,
  y: number,
  length: number,
): void {
  if ((layer.wireStyle || "single") === "none") return;
  const wAlpha = (num(layer.wireOpacity, 100, 0, 100) / 100) * FRINGE_WIRE_ALPHA_RATIO;
  if (wAlpha <= 0.01) return;
  ctx.globalAlpha = wAlpha;
  strokeCurve(
    ctx,
    [
      [x, y],
      [x, y + length],
    ],
    layer.wireColor || "#8d9c91",
    1,
  );
  ctx.globalAlpha = 1;
}

function pickFringeBulb(
  fc: FringeContext,
  k: number,
  globalIdx: number,
  rndIdx: number,
  prevV: { col: number; col2: number; pool: number; pool2: number },
  prevStrandCols: readonly number[],
  prevStrandPool: readonly number[],
): { col: string; item: PoolItem; cIdx: number; pIdx: number } {
  const seqIdx = globalIdx + (k - 1);
  const cIdx =
    fc.colorMode === "random"
      ? pick2D(
          rndIdx,
          fc.palette.length,
          fc.seed + 17,
          prevV.col,
          prevStrandCols[k - 1] ?? -1,
          prevV.col2,
        )
      : seqIdx % fc.palette.length;
  const pIdx =
    fc.shapeMode === "random"
      ? pick2D(
          rndIdx,
          fc.pool.length,
          fc.seed + 53,
          prevV.pool,
          prevStrandPool[k - 1] ?? -1,
          prevV.pool2,
        )
      : seqIdx % fc.pool.length;
  prevV.col2 = prevV.col;
  prevV.col = cIdx;
  prevV.pool2 = prevV.pool;
  prevV.pool = pIdx;
  return {
    col: fc.palette[cIdx] ?? "#ffd686",
    item: fc.pool[pIdx] ?? { shape: "classic", image: null },
    cIdx,
    pIdx,
  };
}

function drawFringeStrand(
  fc: FringeContext,
  x: number,
  y: number,
  globalIdx: number,
  baseColor: string,
  chosen: PoolItem,
  prevStrandCols: readonly number[],
  prevStrandPool: readonly number[],
): { cols: number[]; pool: number[] } {
  const { rc, layer, seed, fLen, bulbSize, jitter, glow } = fc;
  const spread = jitter * FRINGE_LENGTH_JITTER_MAX;
  const rawLen = fLen * (1 - spread + noise(globalIdx, seed) * spread);
  const isFlat = layer.fringeAlign === "flat";
  const flatTarget = Math.max(fc.maxCurveY + 6, fc.minCurveY + rawLen);
  const length = isFlat ? Math.max(4, flatTarget - y) : rawLen;

  drawFringeWire(rc.ctx, layer, x, y, length);

  const flatRef = Math.max(fc.maxCurveY + 6, fc.minCurveY + fLen);
  const refLen = isFlat ? Math.max(1, flatRef - y) : Math.max(1, fLen);
  const count =
    Number.isInteger(layer.fringeBulbs) && (layer.fringeBulbs ?? 0) >= 1
      ? Math.max(1, Math.round(((layer.fringeBulbs as number) * length) / refLen))
      : Math.max(1, Math.round(length / 20));
  const perBulb = layer.fringeMix === "bulb" || layer.fringeMix === "seq";
  const curCols: number[] = [];
  const curPool: number[] = [];
  const prevV = { col: -1, col2: -1, pool: -1, pool2: -1 };

  for (let k = 1; k <= count; k++) {
    const frac = count <= 1 ? 1 : (k - 0.5) / (count - 0.5);
    const by = y + frac * length;
    const rndIdx = globalIdx * 31 + k;
    const sideSign = noise(rndIdx * 11 + 5, seed) < 0.5 ? -1 : 1;
    const ang =
      k === count ? 0 : sideSign * (0.22 + noise(rndIdx * 7 + 3, seed) * (0.14 + jitter * 0.16));

    let col = baseColor;
    let item = chosen;
    if (perBulb) {
      const picked = pickFringeBulb(
        fc,
        k,
        globalIdx,
        rndIdx,
        prevV,
        prevStrandCols,
        prevStrandPool,
      );
      curCols.push(picked.cIdx);
      curPool.push(picked.pIdx);
      col = picked.col;
      item = picked.item;
    }

    rc.ctx.globalAlpha = blinkAlpha(layer, rc.seconds, globalIdx, seed, k - 1, count > 1, x, by);
    drawLight(rc, x, by, bulbSize, col, ang, item.image, glow, item.shape);
  }

  return { cols: curCols, pool: curPool };
}

function resolveFringeLength(
  layer: EffectParams,
  fringe: boolean,
  size: number,
  refH: number,
): number {
  if (Number.isFinite(layer.fringePct)) {
    return (Math.max(10, refH - size * 0.6) * num(layer.fringePct, 0, 0, 100)) / 100;
  }

  return fringe ? num(layer.fringeLen ?? layer.size, 90, 10, 600) : num(layer.fringeLen, 0, 0, 600);
}

function curveYBounds(curve: readonly Point2D[]): { minY: number; maxY: number } {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, cy] of curve) {
    if (cy < minY) minY = cy;
    if (cy > maxY) maxY = cy;
  }

  return { minY, maxY };
}

function buildGarlandPool(rc: RenderContext, layer: EffectParams): PoolItem[] {
  const imgs = assetsOf(rc.images, layer);
  const shapes = Array.isArray(layer.bulbShapes)
    ? layer.bulbShapes
    : imgs.length
      ? []
      : [layer.bulbShape || "classic"];
  const rawAssets = Array.isArray(layer.assets) ? layer.assets : layer.asset ? [layer.asset] : [];
  return buildItemPool(shapes, rawAssets, layer.poolOrder, rc.images, "classic");
}

function drawGarlandBulbs(
  fc: FringeContext,
  curve: SmoothCurve,
  evenStep: number,
  itemOffset: number,
  drawFringe: boolean,
  pickStates: PickStates | null,
): number {
  const { rc, layer, seed, palette, pool, colorMode, shapeMode, jitter, bulbSize, glow } = fc;
  const colorState = pickStates?.color ?? { prev: -1 };
  const poolState = pickStates?.pool ?? { prev: -1 };

  let prevStrandCols: number[] = [];
  let prevStrandPool: number[] = [];
  let countOut = 0;

  distribute(curve, evenStep, evenStep * 0.5, (x, y, _dx, _dy, i) => {
    const globalIdx = itemOffset + i;
    countOut = i + 1;
    const baseColor =
      palette[pickIndex(globalIdx, palette.length, seed + 17, colorMode, colorState)] ?? "#ffd686";
    const chosen = pool[pickIndex(globalIdx, pool.length, seed + 53, shapeMode, poolState)] ?? {
      shape: "classic",
      image: null,
    };

    if (drawFringe) {
      const next = drawFringeStrand(
        fc,
        x,
        y,
        globalIdx,
        baseColor,
        chosen,
        prevStrandCols,
        prevStrandPool,
      );
      prevStrandCols = next.cols;
      prevStrandPool = next.pool;
      return;
    }

    rc.ctx.globalAlpha = blinkAlpha(layer, rc.seconds, globalIdx, seed);
    const sScale = 1 + (noise(globalIdx * 5 + 1, seed) - 0.5) * jitter * BULB_SIZE_JITTER_RATIO;
    const ang =
      (noise(globalIdx * 7 + 3, seed) - 0.5) * (BULB_SWAY_BASE_RAD + jitter * BULB_SWAY_JITTER_RAD);
    drawLight(
      rc,
      x,
      y,
      Math.max(2, bulbSize * sScale),
      baseColor,
      ang,
      chosen.image,
      glow,
      chosen.shape,
    );
  });

  return countOut;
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
): number {
  const size = num(layer.size, 18, 2, 120);
  const fLen = resolveFringeLength(layer, fringe, size, refH);
  const useFringe = fringe || fLen > 0.5;
  const spacing = num(layer.spacing, useFringe ? 30 : 42, 4, 4000);
  const palette = paletteOf(layer, useFringe ? "#e1edff" : "#ffd686");
  const colorMode = layer.colorMode || "seq";
  const shapeMode = layer.shapeMode || colorMode;
  const jitter = num(layer.jitter, 0, 0, 100) / 100;
  const glow = num(layer.glow, 85, 0, 200);

  const baseCurve = wireCurve(
    pts,
    num(layer.interval, 260, 10, 6000),
    num(layer.sag, useFringe ? 0 : 16, 0, 200),
    layer.spansCount,
    !!pts._smooth,
  );
  const wShape = layer.wireShape || (layer.wireStyle === "wave" ? "wave" : "straight");
  const curve = shapeCurve(baseCurve, wShape, seed, 1);
  drawWire(rc.ctx, curve, layer, seed);

  const totalLen = curveLength(curve);
  const slots = forcedSlots >= 1 ? forcedSlots : Math.max(1, Math.round(totalLen / spacing));
  const evenStep = totalLen / slots;
  const pool = buildGarlandPool(rc, layer);
  const { minY, maxY } = curveYBounds(curve);
  const isVertical =
    pts.length === 2 && pts[0] && pts[1] ? Math.abs(pts[1][0] - pts[0][0]) < 1 : false;

  const fc: FringeContext = {
    rc,
    layer,
    seed,
    fLen,
    bulbSize: size,
    jitter,
    glow,
    palette,
    pool,
    colorMode,
    shapeMode,
    minCurveY: minY,
    maxCurveY: maxY,
  };

  return drawGarlandBulbs(fc, curve, evenStep, itemOffset, useFringe && !isVertical, pickStates);
}
