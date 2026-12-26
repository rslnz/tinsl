import { createFeatherMeasure } from "../shared/geometry/feather.js";
import type { Point2D } from "../shared/index.js";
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
  lighting: Map<string, Sprite>;
  textures: Map<string, HTMLCanvasElement>;
  composites: Map<string, HTMLCanvasElement>;
  measureFeather: ReturnType<typeof createFeatherMeasure>;
  particleBuffer?: HTMLCanvasElement;
  maskBuffers: Map<string, MaskBuffer>;
  masks: Map<string, HTMLCanvasElement>;
  bulbs: Map<string, Sprite>;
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

export function createRenderCache(): RenderCache {
  return {
    effects: new EffectCache(),
    lighting: new Map(),
    textures: new Map(),
    composites: new Map(),
    measureFeather: createFeatherMeasure(),
    maskBuffers: new Map(),
    masks: new Map(),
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

export function disposeRenderCache(cache: RenderCache) {
  cache.effects.clear();
  cache.particleBuffer = undefined;
  for (const entry of Object.values(cache)) if (entry instanceof Map) entry.clear();
}
