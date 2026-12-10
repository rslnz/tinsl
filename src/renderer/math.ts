import { catenarySpan, curveLength, type Point2D } from "../shared/index.js";
import { type ImageMap, type LoadedImage, resolveImageFrame } from "./animated-image.js";

export type Rgb = readonly [number, number, number];

export interface PickState {
  prev: number;
  prev2?: number;
  bag?: number[];
  bagNo?: number;
}

export interface PickStates {
  color: PickState;
  pool: PickState;
}

export interface SceneLight {
  x: number;
  y: number;
  rgb: Rgb;
  a: number;
  rad: number;
}

export interface TinselReflection {
  x: number;
  y: number;
  midX: number;
  midY: number;
  endX: number;
  endY: number;
  w: number;
  baseRgb: Rgb;
  sparkle: number;
  shimmerWave: number;
  n3: number;
  sr: number;
}

export interface Sprite {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ImageSprite extends Sprite {
  image: CanvasImageSource;
}

export interface AtmoParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  nDepth: number;
  rot: number;
  rotSign: number;
  flip: number;
  phase: number;
}

export interface AtmoSim {
  particles: AtmoParticle[];
  lastT: number;
}

export interface RenderCache {
  bulbs: Map<string, Sprite>;
  imgBulbs: Map<string, ImageSprite>;
  atmo: Map<string, AtmoSim>;
}

export interface RenderContext {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  seconds: number;
  images: ImageMap;
  cache: RenderCache;
  sceneLights: SceneLight[];
  tinselReflections: TinselReflection[];
}

export interface CurvePoint extends Array<number> {
  0: number;
  1: number;
}

export interface SmoothCurve extends Array<Point2D> {
  _smooth?: boolean;
}

export interface PoolItem {
  shape: string;
  image: LoadedImage | null;
}

export function createRenderCache(): RenderCache {
  return {
    bulbs: new Map(),
    imgBulbs: new Map(),
    atmo: new Map(),
  };
}

export function hash(text: string): number {
  let seed = 2166136261;
  for (const c of String(text)) {
    seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
  }

  return seed >>> 0;
}

export function noise(index: number, seed: number): number {
  let n = Math.imul(index + 1, 0x45d9f3b) ^ seed;
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function num(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

export function paletteOf(
  layer: { colors?: string[]; color?: string },
  fallback: string,
): string[] {
  if (Array.isArray(layer.colors) && layer.colors.length) return layer.colors;
  return [layer.color || fallback];
}

function swapBagIdx(bag: number[], i: number, j: number): void {
  const tmp = bag[i] ?? i;
  bag[i] = bag[j] ?? j;
  bag[j] = tmp;
}

function isBagConflict(val: number | undefined, len: number, state: PickState): boolean {
  return val === state.prev || (len >= 3 && val === state.prev2);
}

function avoidBagRepeats(bag: number[], len: number, bSeed: number, state: PickState): void {
  if (state.prev < 0) return;

  if (isBagConflict(bag[0], len, state)) {
    const good: number[] = [];
    for (let k = 1; k < len; k++) {
      if (!isBagConflict(bag[k], len, state)) good.push(k);
    }

    const sw = good.length
      ? (good[Math.floor(noise(99, bSeed) * good.length)] ?? 1)
      : 1 + Math.floor(noise(99, bSeed) * (len - 1));
    swapBagIdx(bag, 0, sw);
  }

  if (len >= 4 && bag[1] === state.prev) {
    swapBagIdx(bag, 1, 2 + Math.floor(noise(101, bSeed) * (len - 2)));
  }
}

function refillShuffledBag(len: number, seed: number, state: PickState): number[] {
  const bag = Array.from({ length: len }, (_, k) => k);
  state.bagNo = (state.bagNo ?? 0) + 1;
  const bSeed = seed ^ Math.imul(state.bagNo, 0x9e3779b1);

  for (let k = len - 1; k > 0; k--) {
    const j = Math.floor(noise(k * 17 + 3, bSeed) * (k + 1));
    swapBagIdx(bag, k, j);
  }

  avoidBagRepeats(bag, len, bSeed, state);
  return bag;
}

export function pickIndex(
  i: number,
  len: number,
  seed: number,
  mode: string,
  state: PickState,
): number {
  if (len <= 1) return 0;
  if (mode !== "random") return i % len;

  if (len === 2) {
    let idx = noise(i * 13 + 7, seed) < 0.5 ? 0 : 1;
    if (state.prev >= 0 && state.prev === state.prev2 && idx === state.prev) {
      idx = 1 - state.prev;
    }

    state.prev2 = state.prev;
    state.prev = idx;
    return idx;
  }

  if (!state.bag?.length) {
    state.bag = refillShuffledBag(len, seed, state);
  }

  const idx = state.bag.shift() ?? 0;
  state.prev2 = state.prev;
  state.prev = idx;
  return idx;
}

function collectAvailable(len: number, prevV: number, prevH: number): number[] {
  const avail: number[] = [];
  for (let m = 0; m < len; m++) {
    if (m !== prevV && m !== prevH) avail.push(m);
  }

  if (avail.length) return avail;
  for (let m = 0; m < len; m++) {
    if (m !== prevV) avail.push(m);
  }

  return avail;
}

export function pick2D(
  idxSeed: number,
  len: number,
  seedVal: number,
  prevV: number,
  prevH: number,
  prevV2 = -1,
): number {
  if (len <= 1) return 0;
  if (len === 2) {
    let idx = noise(idxSeed * 13 + 7, seedVal) < 0.5 ? 0 : 1;
    if (prevV >= 0 && prevV === prevV2 && idx === prevV) idx = 1 - prevV;
    return idx;
  }

  const avail = collectAvailable(len, prevV, prevH);
  if (!avail.length) return 0;
  return avail[Math.floor(noise(idxSeed * 13 + 7, seedVal) * avail.length)] ?? 0;
}

export function hexToRgb(hex: string | undefined, fallback: Rgb = [34, 92, 71]): Rgb {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return fallback;
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

export function mixRgb(rgb: Rgb, target: Rgb, t: number): string {
  const r = Math.round(rgb[0] + (target[0] - rgb[0]) * t);
  const g = Math.round(rgb[1] + (target[1] - rgb[1]) * t);
  const b = Math.round(rgb[2] + (target[2] - rgb[2]) * t);
  return `rgb(${r},${g},${b})`;
}

export function shadeHex(hex: string | undefined, amt: number): string {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex ?? "");
  if (!m) return hex || "#314339";
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(Number.parseInt(m[1] ?? "31", 16) + amt);
  const g = clamp(Number.parseInt(m[2] ?? "43", 16) + amt);
  const b = clamp(Number.parseInt(m[3] ?? "39", 16) + amt);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export function smooth1D(x: number, s: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * f * (f * (f * 6 - 15) + 10);
  return noise(i, s) * (1 - u) + noise(i + 1, s) * u;
}

export function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

export function getImage(images: ImageMap, id: string | undefined): LoadedImage | null {
  if (!id) return null;
  const image = images[id];
  return image?.naturalWidth && image.naturalHeight ? image : null;
}

export function assetsOf(
  images: ImageMap,
  layer: { assets?: string[]; asset?: string },
): LoadedImage[] {
  const raw =
    Array.isArray(layer.assets) && layer.assets.length
      ? layer.assets
      : layer.asset
        ? [layer.asset]
        : [];
  const out: LoadedImage[] = [];
  for (const id of raw) {
    const im = getImage(images, id);
    if (im) out.push(im);
  }

  return out;
}

export function drawAsset(
  ctx: CanvasRenderingContext2D,
  image: LoadedImage,
  x: number,
  y: number,
  h: number,
  anchor: number,
  seconds: number,
): void {
  const { img } = resolveImageFrame(image, seconds);
  const frame = img as {
    naturalWidth?: number;
    naturalHeight?: number;
    width?: number;
    height?: number;
  };
  const iw = frame.naturalWidth || frame.width || 1;
  const ih = frame.naturalHeight || frame.height || 1;
  const w = (h * iw) / ih;
  ctx.drawImage(img, x - w / 2, y - h * anchor, w, h);
}

export function strokeCurve(
  ctx: CanvasRenderingContext2D,
  points: readonly Point2D[],
  color: string,
  weight: number,
): void {
  const first = points[0];
  if (!first) return;
  ctx.beginPath();
  ctx.moveTo(first[0], first[1]);
  for (let i = 1; i < points.length; i++) {
    const pt = points[i];
    if (pt) ctx.lineTo(pt[0], pt[1]);
  }

  ctx.strokeStyle = color;
  ctx.lineWidth = weight;
  ctx.stroke();
}

export type SampledPoint = readonly [number, number, number, number, number];

export function sampleCurve(curve: readonly Point2D[], step = 3): SampledPoint[] {
  const out: SampledPoint[] = [];
  let acc = 0;

  for (let i = 1; i < curve.length; i++) {
    const prev = curve[i - 1];
    const curr = curve[i];
    if (!prev || !curr) continue;
    const dx = curr[0] - prev[0];
    const dy = curr[1] - prev[1];
    const seg = Math.hypot(dx, dy);
    if (seg < 0.001) continue;
    const nx = -dy / seg;
    const ny = dx / seg;
    const n = Math.max(1, Math.ceil(seg / step));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const t = k / n;
      out.push([prev[0] + dx * t, prev[1] + dy * t, nx, ny, acc + seg * t]);
    }

    acc += seg;
  }

  return out;
}

export function shapeCurve(
  curve: readonly Point2D[],
  shape: string | undefined,
  seed = 0,
  ampScale = 1,
): Point2D[] {
  if (!shape || shape === "straight") return [...curve];
  const pts = sampleCurve(curve, 3);
  if (pts.length < 2) return [...curve];
  const totalD = pts[pts.length - 1]?.[4] || 1;
  const ph1 = noise(13, seed) * Math.PI * 2;
  const ph2 = noise(29, seed) * Math.PI * 2;

  if (shape === "wave") {
    const f1 = 0.026 + noise(19, seed) * 0.018;
    const f2 = f1 * (1.7 + noise(23, seed) * 0.5);
    const amp = (5 + noise(31, seed) * 3.5) * ampScale;
    return pts.map(([x, y, nx, ny, d]) => {
      const env = Math.min(1, d / 22, (totalD - d) / 22);
      const wv = Math.sin(d * f1 + ph1) * 0.72 + Math.sin(d * f2 + ph2) * 0.28;
      const off = wv * amp * env;
      return [x + nx * off, y + ny * off];
    });
  }

  if (shape === "zigzag") {
    const period = 36 + noise(41, seed) * 26;
    const offset0 = noise(53, seed) * period;
    const amp = (5.5 + noise(59, seed) * 3.5) * ampScale;
    return pts.map(([x, y, nx, ny, d]) => {
      const env = Math.min(1, d / 20, (totalD - d) / 20);
      const u = ((((d + offset0) / period) % 1) + 1) % 1;
      const tri = 1 - 4 * Math.abs(u - 0.5);
      const soft = Math.tanh(tri * 1.4) / Math.tanh(1.4);
      const off = soft * amp * env;
      return [x + nx * off, y + ny * off];
    });
  }

  return [...curve];
}

function wireSmoothCurve(
  points: readonly Point2D[],
  interval: number,
  s: number,
  spansCount: number | undefined,
): Point2D[] {
  if (s <= 0.0005 || points.length < 2) return [...points];
  const totalLen = curveLength(points);
  if (totalLen < 0.0001) return [...points];
  const spans =
    Number.isInteger(spansCount) && (spansCount ?? 0) >= 1
      ? Math.min(48, spansCount as number)
      : Math.min(1024, Math.max(1, Math.round(totalLen / Math.max(10, interval))));
  const spanLen = totalLen / spans;
  const first = points[0];
  if (!first) return [];
  const result: Point2D[] = [first];
  let walked = 0;

  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) continue;
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    walked += segLen;
    const u = (walked % spanLen) / spanLen;
    const horiz = segLen > 0.001 ? Math.abs(b[0] - a[0]) / segLen : 0;
    const droop = s * spanLen * 0.55 * 4 * u * (1 - u) * horiz;
    result.push([b[0], b[1] + droop]);
  }

  return result;
}

function appendWireSegment(
  prev: Point2D,
  curr: Point2D,
  interval: number,
  s: number,
  spansCount: number | undefined,
  result: Point2D[],
): void {
  const dx = curr[0] - prev[0];
  const dy = curr[1] - prev[1];
  const len = Math.hypot(dx, dy);
  if (len < 0.0001) return;

  const spans =
    Number.isInteger(spansCount) && (spansCount ?? 0) >= 1
      ? Math.min(48, spansCount as number)
      : Math.min(1024, Math.max(1, Math.round(len / Math.max(10, interval))));
  const sdx = dx / spans;
  const sdy = dy / spans;
  const slen = len / spans;
  const horiz = Math.abs(sdx) / slen;
  const wireLen = s > 0.0005 && horiz > 0.05 ? slen * (1 + (8 / 3) * s * s * horiz * horiz) : 0;

  for (let span = 0; span < spans; span++) {
    const ax = prev[0] + sdx * span;
    const ay = prev[1] + sdy * span;
    const bx = ax + sdx;
    const by = ay + sdy;
    if (wireLen > 0) catenarySpan(ax, ay, bx, by, wireLen, result);
    else result.push([bx, by]);
  }
}

export function wireCurve(
  points: readonly Point2D[],
  interval: number,
  sag: number,
  spansCount: number | undefined,
  smooth = false,
): Point2D[] {
  const s = Math.max(0, sag) / 100;
  if (smooth) return wireSmoothCurve(points, interval, s, spansCount);
  const first = points[0];
  if (!first) return [];

  const result: Point2D[] = [first];
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    if (prev && curr) appendWireSegment(prev, curr, interval, s, spansCount, result);
  }

  return result;
}

function appendPoolToken(
  tok: string,
  shapes: readonly string[],
  rawAssets: readonly string[],
  images: ImageMap,
  fallbackShape: string,
  usedShapes: Set<string>,
  usedAssets: Set<string>,
  pool: PoolItem[],
): void {
  if (tok.startsWith("s:")) {
    const s = tok.slice(2);
    if (shapes.includes(s) && !usedShapes.has(s)) {
      usedShapes.add(s);
      pool.push({ shape: s, image: null });
    }

    return;
  }

  if (tok.startsWith("a:")) {
    const id = tok.slice(2);
    const im = getImage(images, id);
    if (rawAssets.includes(id) && im && !usedAssets.has(id)) {
      usedAssets.add(id);
      pool.push({ shape: fallbackShape, image: im });
    }
  }
}

export function buildItemPool(
  shapes: readonly string[],
  rawAssets: readonly string[],
  poolOrder: readonly string[] | undefined,
  images: ImageMap,
  fallbackShape: string,
): PoolItem[] {
  const pool: PoolItem[] = [];
  const usedShapes = new Set<string>();
  const usedAssets = new Set<string>();

  if (Array.isArray(poolOrder)) {
    for (const tok of poolOrder) {
      if (typeof tok === "string") {
        appendPoolToken(
          tok,
          shapes,
          rawAssets,
          images,
          fallbackShape,
          usedShapes,
          usedAssets,
          pool,
        );
      }
    }
  }

  for (const s of shapes) {
    if (!usedShapes.has(s)) pool.push({ shape: s, image: null });
  }

  for (const id of rawAssets) {
    const im = getImage(images, id);
    if (im && !usedAssets.has(id)) pool.push({ shape: fallbackShape, image: im });
  }

  if (!pool.length) pool.push({ shape: fallbackShape, image: null });
  return pool;
}
