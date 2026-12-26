import {
  frameSize,
  type ImageMap,
  type LoadedImage,
  resolveImageFrame,
} from "./images/animated-image.js";
import type { PickState, PoolItem, Rgb } from "./render-cache.js";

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

export function paletteOf(layer: { colors?: string[] }, fallback: string): string[] {
  if (Array.isArray(layer.colors) && layer.colors.length) return layer.colors;
  return [fallback];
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

export function rgba(rgb: Rgb, a: number): string {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
}

export function mixRgb(rgb: Rgb, target: Rgb, t: number): string {
  const r = Math.round(rgb[0] + (target[0] - rgb[0]) * t);
  const g = Math.round(rgb[1] + (target[1] - rgb[1]) * t);
  const b = Math.round(rgb[2] + (target[2] - rgb[2]) * t);
  return `rgb(${r},${g},${b})`;
}

export function shadeHex(hex: string | undefined, amt: number): string {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return hex || "#314339";
  const rgb = hexToRgb(hex, [49, 67, 57]);
  const toHex = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v + amt)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`;
}

export function smooth1D(x: number, s: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * f * (f * (f * 6 - 15) + 10);
  return noise(i, s) * (1 - u) + noise(i + 1, s) * u;
}

export function smoothstep(e0: number, e1: number, x: number): number {
  if (e1 === e0) return x < e0 ? 0 : 1;
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function getImage(images: ImageMap, id: string | undefined): LoadedImage | null {
  if (!id) return null;
  const image = images[id];
  return image?.naturalWidth && image.naturalHeight ? image : null;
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
  const { width, height } = frameSize(img);
  const w = (h * width) / height;
  ctx.drawImage(img, x - w / 2, y - h * anchor, w, h);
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

// OBS already supplies the physical output resolution through its browser viewport.
export function canvasPixelRatio(view: Window): number {
  return "obsstudio" in view ? 1 : Math.min(2, view.devicePixelRatio || 1);
}
