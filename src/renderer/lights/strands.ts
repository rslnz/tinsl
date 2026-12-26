import {
  type EffectParams,
  type LightMounting,
  strandDirection,
  strandThickness,
} from "../../shared/index.js";
import { strokeCurve } from "../canvas.js";
import { noise, num, pick2D } from "../math.js";
import type { PoolItem, RenderContext } from "../render-cache.js";
import { drawLight } from "./bulb-sprites.js";
import { blinkAlpha } from "./motion.js";

const FRINGE_WIRE_ALPHA_RATIO = 0.72;

const FRINGE_LENGTH_JITTER_MAX = 0.75;

export const BULB_SIZE_JITTER_RATIO = 0.5;

export const BULB_SWAY_BASE_RAD = 0.24;

export const BULB_SWAY_JITTER_RAD = 0.22;

export interface FringeContext {
  wavePhase?: number;
  rc: RenderContext;
  layer: EffectParams;
  seed: number;
  fLen: number;
  mounting: LightMounting;
  winding: number;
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
  width: number,
): void {
  if (layer.wireStyle === "none" && layer.mounting === undefined) return;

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
    width,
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

function strandBulbAngle(
  fc: FringeContext,
  orientation: number,
  index: number,
  bulb: number,
  last: boolean,
): number {
  if (fc.layer.bulbOrientation === "alternating") return orientation + ((bulb - 1) % 2) * Math.PI;
  if (fc.layer.bulbOrientation === "mixed") return noise(index * 23 + 13, fc.seed) * 2 * Math.PI;
  if (last || fc.layer.bulbOrientation) return orientation;

  const sign = noise(index * 11 + 5, fc.seed) < 0.5 ? -1 : 1;

  return orientation + sign * (0.22 + noise(index * 7 + 3, fc.seed) * (0.14 + fc.jitter * 0.16));
}

function flatStrandLength(fc: FringeContext, y: number, len: number, up: boolean): number {
  const target = up
    ? Math.min(fc.minCurveY - 6, fc.maxCurveY - len)
    : Math.max(fc.maxCurveY + 6, fc.minCurveY + len);
  return up ? y - target : target - y;
}

export function drawFringeStrand(
  fc: FringeContext,
  x: number,
  y: number,
  orientation: number,
  globalIdx: number,
  baseColor: string,
  chosen: PoolItem,
  prevStrandCols: readonly number[],
  prevStrandPool: readonly number[],
): { cols: number[]; pool: number[] } {
  const { rc, layer, seed, fLen, bulbSize, jitter, glow } = fc;

  const spread = jitter * FRINGE_LENGTH_JITTER_MAX;
  const rawLen = fLen * (1 - spread + noise(globalIdx, seed) * spread);

  const up = strandDirection(layer) === "up";
  const direction = up ? -1 : 1;
  const isFlat = layer.fringeAlign === "flat";
  const length = isFlat ? Math.max(4, flatStrandLength(fc, y, rawLen, up)) : rawLen;

  drawFringeWire(rc.ctx, layer, x, y, length * direction, strandThickness(layer));

  const refLen = isFlat ? Math.max(1, flatStrandLength(fc, y, fLen, up)) : Math.max(1, fLen);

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
    const by = y + direction * frac * length;
    const rndIdx = globalIdx * 31 + k;
    const angle = strandBulbAngle(fc, orientation, rndIdx, k, k === count);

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

    rc.ctx.globalAlpha = blinkAlpha(
      layer,
      rc.seconds,
      globalIdx,
      seed,
      k - 1,
      count > 1,
      x,
      by,
      fc.wavePhase,
    );
    drawLight(rc, x, by, bulbSize, col, angle, item.image, glow, item.shape);
  }

  return { cols: curCols, pool: curPool };
}
