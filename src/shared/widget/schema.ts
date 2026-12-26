import type { DecorationFormat } from "../decoration-format.js";
import type { ZoneRuns } from "../zones/zones.js";
import type { CutoutMask } from "./cutouts.js";
import { defaultLighting, type Lighting } from "./lighting.js";
import { defaultNeon, type Neon, type NeonSection } from "./neon.js";
import { defaultTextures, type Textures } from "./textures.js";

export type { Lighting } from "./lighting.js";

export const MAX_POOL_ITEMS = 7;

export const CONTOUR_LIGHT_SPACING = { min: 8, max: 240, initial: 40 } as const;

export type Point2D = [number, number];

export type PathPoint = [number, number] | [number, number, number];

export type FramePads = [number, number, number, number];

type TrackKind = "path";

export type OrnamentType = "garland" | "cap" | "icicles" | "tinsel";
type EffectType = OrnamentType | "neon" | "textures" | "lighting";

export type ColorOrderMode = "seq" | "random";

export type WireStyle = "single" | "double" | "braid" | "none";

export type WireShape = "straight" | "wave" | "zigzag";

export const blinkModes = ["off", "wave", "breathe", "alternate", "random"] as const;
export type BlinkMode = (typeof blinkModes)[number];

export type BlinkDir = "right" | "left";

export type BlinkTarget = "strand" | "bulb";

export type FringeMix = "strand" | "bulb" | "seq";

export type FringeAlign = "sag" | "flat";

export type LightMounting = "wire" | "hanging";

export type StrandDirection = "down" | "up";

export const EMOJI_PREFIX = "emoji:";

export function emojiGlyph(shape: string): string | null {
  return shape.startsWith(EMOJI_PREFIX) ? shape.slice(EMOJI_PREFIX.length) || null : null;
}

export function firstGrapheme(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  if (typeof Intl.Segmenter === "function") {
    for (const part of new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(
      trimmed,
    )) {
      return part.segment;
    }
  }

  return [...trimmed][0] ?? "";
}

export function isTinselEffect(effect: Pick<DecorEffect, "type" | "kind">): boolean {
  return effect.type === "tinsel" || (effect.type === "garland" && effect.kind === "tinsel");
}

export function isLightsEffect(effect: Pick<DecorEffect, "type" | "kind">): boolean {
  return effect.type === "garland" && effect.kind !== "tinsel";
}

export function toggleMotion<M extends string>(
  value: { motion: M | "off"; savedMotion?: M },
  enabled: boolean,
  fallback: M,
): { motion: M | "off"; savedMotion?: M } {
  if (enabled) return { motion: value.savedMotion ?? fallback };
  return { motion: "off", savedMotion: value.motion === "off" ? value.savedMotion : value.motion };
}

export type BulbOrientation =
  | "down"
  | "up"
  | "left"
  | "right"
  | "inward"
  | "outward"
  | "alternating"
  | "mixed";

export interface EffectParams {
  textures?: Textures;
  waveOrigin?: "contour" | "zone";
  savedSag?: number;
  savedMotion?: BlinkMode;
  kind?: "bulbs" | "tinsel";

  visible?: boolean;
  size?: number;
  overhang?: number;
  mounting?: LightMounting;
  mountDirection?: StrandDirection;
  mountLength?: number;
  mountHeight?: number;
  strandWidth?: number;
  bulbOrientation?: BulbOrientation;
  spacing?: number;
  fringeBulbs?: number;
  fringeMix?: FringeMix;
  fringeAlign?: FringeAlign;
  bulbShapes?: string[];
  shapeMode?: ColorOrderMode;
  poolOrder?: string[];
  glow?: number;
  spansCount?: number;
  sag?: number;
  interval?: number;
  wireStyle?: WireStyle;
  wireShape?: WireShape;
  wireColor?: string;
  wireOpacity?: number;
  itemCount?: number;
  jitter?: number;
  blinkMode?: BlinkMode;
  blinkSmooth?: number;
  blinkDuty?: number;
  blinkDir?: BlinkDir;
  blinkAngle?: number;
  blinkTarget?: BlinkTarget;
  cycles?: number;
  depth?: number;
  fullness?: number;
  sparkle?: number;
  colors?: string[];
  colorMode?: ColorOrderMode;
  assets?: string[];
  seed?: number;
}

export interface SegmentParams extends EffectParams {
  neon?: NeonSection;
  lighting?: Partial<Lighting>;
}

export interface DecorEffect extends EffectParams {
  neon?: Neon;
  lighting?: Lighting;
  id: string;
  type: EffectType;
  name?: string;
  curveGroups?: number[];
  zoneRuns?: ZoneRuns;
  segmentOverrides?: Record<string, SegmentParams>;
}

export interface DecorTrack {
  id: string;
  kind: TrackKind;
  name?: string;
  visible?: boolean;
  editableContour?: boolean;
  closed?: boolean;
  smooth?: boolean;
  points?: PathPoint[];
  effects: DecorEffect[];
}

export interface AtmosphereLayer {
  id: string;
  type: "snow";
  density: number;
  size: number;
  speed: number;
  wind: number;
  dynamicWind?: boolean;
  windLimit?: number;
  windPeriod?: number;
  windHold?: number;
  windCalm?: number;
  windStrong?: number;
  variableWind?: boolean;
  gustMin?: number;
  swirlMin?: number;
  windScaleMin?: number;
  gustDurationMin?: number;
  gustDuration?: number;
  gustIntervalMin?: number;
  gustInterval?: number;
  windScale?: number;
  gusts?: number;
  swirl?: number;
  sway?: number;
  spin?: number;
  particlesEnabled?: boolean;
  fogEnabled?: boolean;
  fogMode?: "mist" | "fog";
  fogScale?: number;
  turbulence?: number;
  haze?: number;
  drift?: number;
  hazeColor?: string;
  glow?: number;
  opacity?: number;
  jitter: number;
  flakeShapes?: string[];
  shapeMode?: ColorOrderMode;
  poolOrder?: string[];
  colors: string[];
  colorMode?: ColorOrderMode;
  assets?: string[];
  seed?: number;
  clipPath?: Point2D[];
  cutouts?: CutoutMask[];
  name?: string;
  visible?: boolean;
}

export type CanvasLayer = DecorTrack | AtmosphereLayer;

export interface CanvasWidget extends DecorationFormat {
  referenceSize?: StageSize;
  id: string;
  type: "canvas";
  layers: CanvasLayer[];
  pads?: FramePads;
}

export function isDecorTrack(layer: CanvasLayer): layer is DecorTrack {
  return !("type" in layer) || layer.type === undefined;
}

export type WidgetConfig = CanvasWidget;

interface StageSize {
  w: number;
  h: number;
}

export type ColorPreset = readonly [string, readonly string[]];

export const COLOR_PRESETS: readonly ColorPreset[] = [
  ["Warm", ["#ffd28c", "#ff9e5e", "#fff2cc"]],
  ["Classic", ["#ff6b6b", "#ffd28c", "#69db7c", "#74c0fc"]],
  ["Ice", ["#e7f5ff", "#a5d8ff", "#74c0fc", "#ffffff"]],
  ["Festive", ["#ff6b6b", "#f06595", "#cc5de8", "#ffd43b", "#63e6be"]],
  ["Pine", ["#1d4d38", "#2d6a4f", "#40916c", "#143828"]],
  ["Gold", ["#ffd88a", "#e6b84c", "#c8963e", "#fff3cc"]],
];

function shortId(prefix: string): string {
  const g = globalThis as { crypto?: { randomUUID?: () => string } };
  const raw = g.crypto?.randomUUID
    ? g.crypto.randomUUID()
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

  return `${prefix}-${raw.slice(0, 6)}`;
}

const EFFECT_DEFAULTS: Record<
  OrnamentType,
  {
    prefix: string;
    color: string;
    size: number;
    sag: number;
    itemCount: number;
    jitter: number;
    sparkle: number;
  }
> = {
  garland: {
    prefix: "g",
    color: "#ffd28c",
    size: 18,
    sag: 0,
    itemCount: 36,
    jitter: 0,
    sparkle: 40,
  },
  tinsel: {
    prefix: "t",
    color: "#afc7a8",
    size: 22,
    sag: 0,
    itemCount: 36,
    jitter: 20,
    sparkle: 40,
  },
  cap: {
    prefix: "c",
    color: "#f1f8ff",
    size: 18,
    sag: 0,
    itemCount: 36,
    jitter: 40,
    sparkle: 40,
  },
  icicles: {
    prefix: "i",
    color: "#c8ecff",
    size: 48,
    sag: 0,
    itemCount: 28,
    jitter: 55,
    sparkle: 30,
  },
};

export function createEffect(type: EffectType, enabled = true): DecorEffect {
  if (type === "neon") return { id: shortId("n"), type, visible: enabled, neon: defaultNeon() };
  if (type === "textures")
    return { id: shortId("t"), type, visible: enabled, textures: defaultTextures() };
  if (type === "lighting")
    return { id: shortId("l"), type, visible: enabled, lighting: defaultLighting() };

  const def = EFFECT_DEFAULTS[type];
  const isTinsel = type === "tinsel";

  return {
    id: shortId(def.prefix),
    type: isTinsel ? "garland" : type,
    kind: isTinsel ? "tinsel" : type === "garland" ? "bulbs" : undefined,

    visible: enabled,
    size: def.size,
    overhang: 35,
    fringeBulbs: 4,
    bulbShapes: ["classic"],
    glow: 60,
    spansCount: 2,
    sag: def.sag,
    itemCount: def.itemCount,
    jitter: def.jitter,
    blinkMode: type === "garland" ? "wave" : "off",
    cycles: 22,
    depth: 56,
    fullness: 100,
    sparkle: def.sparkle,
    colors: [def.color],
    colorMode: "seq",
    shapeMode: "seq",
    assets: [],
    seed: 0,
  };
}

export function createAtmosphereLayer(id: string): AtmosphereLayer {
  return {
    id,
    type: "snow",
    density: 110,
    size: 7,
    speed: 55,
    wind: 0,
    jitter: 50,
    colors: ["#ffffff"],
    colorMode: "random",
    assets: [],
    seed: 0,
  };
}
