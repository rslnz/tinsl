import { createFeatherMeasure } from "../shared/geometry/feather.js";
import type { Point2D } from "../shared/index.js";
import type { FogGrid } from "./atmosphere/fog-wind.js";
import type { Powder } from "./atmosphere/powder.js";
import { EffectCache } from "./effect-cache.js";
import type { ImageMap, LoadedImage } from "./images/animated-image.js";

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

export interface BulbSprite extends Sprite {
  rgb: Rgb;
}

export interface ImageSprite extends Sprite {
  image: CanvasImageSource;
}

export interface AtmoParticle {
  lift: number;
  calmX: number;
  calmY: number;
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
  powder?: Powder;
  lastT: number;
  width?: number;
  height?: number;
}

export interface FogBuffer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  pixels: ImageData;
  grid?: FogGrid;
  key?: string;
  time?: number;
  color?: string;
}

export interface MaskBuffer {
  canvas: HTMLCanvasElement;
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface RenderCache {
  effects: EffectCache;
  lighting: RasterCache<Sprite>;
  textures: RasterCache<HTMLCanvasElement>;
  composites: RasterCache<HTMLCanvasElement>;
  measureFeather: ReturnType<typeof createFeatherMeasure>;
  particleBuffer?: HTMLCanvasElement;
  maskBuffers: RasterCache<MaskBuffer>;
  masks: RasterCache<HTMLCanvasElement>;
  bulbs: Map<string, BulbSprite>;
  flakes: Map<string, Sprite>;
  fog: Map<string, FogBuffer>;
  imgBulbs: Map<string, ImageSprite>;
  grain: Map<string, HTMLCanvasElement>;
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

export interface SmoothCurve extends Array<Point2D> {
  _smooth?: boolean;
}

export interface PoolItem {
  shape: string;
  image: LoadedImage | null;
}

export const MAX_LIGHT_PIXELS = 524_288;
export const MAX_TEXTURE_PIXELS = 1_500_000;
export const SOFT_MASK_PIXELS = 400_000;

export function createRenderCache(): RenderCache {
  return {
    effects: new EffectCache(),
    lighting: new RasterCache(24, MAX_LIGHT_PIXELS),
    textures: new RasterCache(10, MAX_TEXTURE_PIXELS),
    composites: new RasterCache(6, MAX_TEXTURE_PIXELS),
    measureFeather: createFeatherMeasure(),
    maskBuffers: new RasterCache(8, SOFT_MASK_PIXELS),
    masks: new RasterCache(24, SOFT_MASK_PIXELS, 128),
    bulbs: new Map(),
    flakes: new Map(),
    imgBulbs: new Map(),
    fog: new Map(),
    grain: new Map(),
    atmo: new Map(),
  };
}

export function lruGet<K, V>(map: Map<K, V>, key: K): V | undefined {
  const value = map.get(key);
  if (value === undefined) return undefined;
  map.delete(key);
  map.set(key, value);
  return value;
}

export function lruSet<K, V>(map: Map<K, V>, key: K, value: V, limit: number): void {
  if (map.has(key)) map.delete(key);
  else if (map.size >= limit) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }

  map.set(key, value);
}

type RasterSize = Pick<HTMLCanvasElement, "width" | "height">;
type Raster = RasterSize | { canvas: RasterSize };
const MAX_RASTERS = 64;

function rasterPixels(value: Raster): number {
  const canvas = "canvas" in value ? value.canvas : value;
  return canvas.width * canvas.height;
}

interface Demand {
  current: number;
  previous: number;
}

function advanceDemand(demand: Demand) {
  demand.previous = demand.current;
  demand.current = 0;
}

interface RasterEntry<T> {
  value: T;
  pixels: number;
  demand: Demand;
}

export class RasterCache<T extends Raster> {
  private readonly entries = new Map<string, RasterEntry<T>>();
  // Remember misses and displaced entries without retaining their canvases.
  private readonly uncached = new Map<string, Demand>();
  private readonly budget: number;
  private pixels = 0;

  constructor(
    private readonly capacity: number,
    maxPixels: number,
    private readonly maxEntries = MAX_RASTERS,
  ) {
    this.budget = capacity * maxPixels;
  }

  get size(): number {
    return this.entries.size;
  }

  beginFrame(): void {
    for (const { demand } of this.entries.values()) advanceDemand(demand);
    for (const [key, demand] of this.uncached) {
      if (demand.current) advanceDemand(demand);
      else this.uncached.delete(key);
    }
  }

  clear(): void {
    this.entries.clear();
    this.uncached.clear();
    this.pixels = 0;
  }

  getOrCreate(key: string, create: () => T | undefined): T | undefined {
    const hit = lruGet(this.entries, key);
    if (hit) {
      hit.demand.current++;
      return hit.value;
    }

    const value = create();
    if (!value) return;

    const pixels = rasterPixels(value);
    const demand = this.uncached.get(key) ?? { current: 0, previous: 0 };
    demand.current++;
    if (this.makeRoom(pixels, demand)) {
      this.entries.set(key, { value, pixels, demand });
      this.pixels += pixels;
      this.uncached.delete(key);
    } else {
      lruSet(this.uncached, key, demand, MAX_RASTERS);
    }

    return value;
  }

  private fits(count: number, pixels: number): boolean {
    // Rounding the canvas dimensions can add a row or column to a full-size raster.
    return count <= this.maxEntries && (count <= this.capacity || pixels <= this.budget);
  }

  private makeRoom(pixels: number, demand: Demand): boolean {
    const count = this.size + 1;
    if (this.fits(count, this.pixels + pixels)) return true;

    // Plan the whole eviction first. A failed insertion must leave the cache intact.
    const order = this.evictionOrder(demand);
    let remaining = this.pixels;
    for (const [i, { entry }] of order.entries()) {
      remaining -= entry.pixels;
      if (!this.fits(count - i - 1, remaining + pixels)) continue;

      for (const victim of order.slice(0, i + 1)) {
        this.entries.delete(victim.key);
        lruSet(this.uncached, victim.key, victim.entry.demand, MAX_RASTERS);
      }

      this.pixels = remaining;
      return true;
    }

    return false;
  }

  private evictionOrder(incoming: Demand) {
    const priority = Math.max(incoming.current, incoming.previous);
    const idle = [];
    const active = [];
    for (const [key, entry] of this.entries) {
      const { current, previous } = entry.demand;
      // LRU promotion puts all entries touched this frame at the end.
      if (priority === 1 && current) break;

      // A new scene must be able to replace the old one on its first pass.
      const score = incoming.previous && previous > 1 ? Math.max(current, previous) : current;
      if (score >= priority) continue;
      const candidate = { key, entry, score };
      if (current) active.push(candidate);
      else idle.push(candidate);
    }

    // Evict idle rasters in LRU order. Within a scan, keep the prefix so
    // the next frame can reuse it instead of missing on every lookup.
    return idle.concat(active.reverse()).sort((a, b) => a.score - b.score);
  }
}

export function beginRasterFrame(cache: RenderCache): void {
  cache.lighting.beginFrame();
  cache.textures.beginFrame();
  cache.composites.beginFrame();
  cache.maskBuffers.beginFrame();
  cache.masks.beginFrame();
}

const RASTER_SCALE = 1e9;

// Ignore translation noise and signed zero without merging subpixel edits.
export function rasterCoordinate(value: number): number {
  const rounded = Math.round(value * RASTER_SCALE);
  return rounded === 0 ? 0 : rounded / RASTER_SCALE;
}

export function disposeRenderCache(cache: RenderCache) {
  cache.effects.clear();
  cache.particleBuffer = undefined;
  for (const entry of Object.values(cache)) {
    if (entry instanceof Map || entry instanceof RasterCache) entry.clear();
  }
}
