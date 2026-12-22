import { type DecorationFormat, supportsDecorations } from "../decoration-format.js";
import { type CutoutMask, validMasks } from "./cutouts.js";
import { defaultLighting, isLighting, isLightingPatch, type Lighting } from "./lighting.js";
import { defaultNeon, isNeon, isNeonSection, type Neon, type NeonSection } from "./neon.js";
import { defaultTextures, isTextures, type Textures } from "./textures.js";

export type { Lighting } from "./lighting.js";

export const MAX_POOL_ITEMS = 7;

export const CONTOUR_LIGHT_SPACING = { min: 8, max: 240, initial: 40 } as const;

export type Point2D = [number, number];

export type PathPoint = [number, number] | [number, number, number];

export type FramePads = [number, number, number, number];

type TrackKind = "path";

type EffectType = "garland" | "cap" | "icicles" | "tinsel" | "neon" | "textures" | "lighting";

export type ColorOrderMode = "seq" | "random";

export type WireStyle = "single" | "double" | "braid" | "none";

export type WireShape = "straight" | "wave" | "zigzag";

const blinkModes = ["off", "wave", "breathe", "alternate", "random"] as const;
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

  const Seg = (
    Intl as unknown as {
      Segmenter?: new (
        locale?: string,
        opts?: { granularity: string },
      ) => { segment(s: string): Iterable<{ segment: string }> };
    }
  ).Segmenter;

  if (Seg) {
    for (const part of new Seg(undefined, { granularity: "grapheme" }).segment(trimmed)) {
      return part.segment;
    }
  }

  return [...trimmed][0] ?? "";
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
  zoneRuns?: import("../zones/zones.js").ZoneRuns;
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

export interface AtmosphereWidget {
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
}

export interface AtmosphereLayer extends AtmosphereWidget {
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
  "garland" | "tinsel" | "cap" | "icicles",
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

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validZoneRuns(value: unknown): boolean {
  if (value === undefined) return true;
  if (!isRecord(value)) return false;
  return Object.values(value).every(
    (spans) =>
      Array.isArray(spans) &&
      spans.every((span) => {
        if (!Array.isArray(span) || span.length !== 3) return false;
        const [start, end, zone] = span as unknown[];
        return (
          typeof start === "number" &&
          typeof end === "number" &&
          start >= 0 &&
          end <= 1 &&
          end > start &&
          typeof zone === "number" &&
          Number.isSafeInteger(zone) &&
          zone >= 0
        );
      }),
  );
}

export function validLightOptions(value: Record<string, unknown>) {
  return (
    (value.kind === undefined || value.kind === "bulbs" || value.kind === "tinsel") &&
    (value.blinkDir === undefined || value.blinkDir === "left" || value.blinkDir === "right") &&
    [value.blinkMode, value.savedMotion].every(
      (mode) => mode === undefined || blinkModes.some((entry) => entry === mode),
    )
  );
}

function validSections({ zoneRuns, segmentOverrides }: Record<string, unknown>) {
  if (!validZoneRuns(zoneRuns)) return false;
  if (segmentOverrides === undefined) return true;
  return (
    isRecord(segmentOverrides) &&
    Object.values(segmentOverrides).every(
      (part) =>
        isRecord(part) &&
        (part.visible === undefined || typeof part.visible === "boolean") &&
        (part.lighting === undefined || isLightingPatch(part.lighting)) &&
        (part.neon === undefined || isNeonSection(part.neon)),
    )
  );
}

export function validDecoration(value: unknown): boolean {
  if (!isRecord(value) || !validLightOptions(value) || !validSections(value)) return false;
  switch (value.type) {
    case "lighting":
      return isLighting(value.lighting);
    case "neon":
      return isNeon(value.neon);
    case "textures":
      return isTextures(value.textures);
    default:
      return (
        typeof value.type === "string" &&
        ["garland", "tinsel", "cap", "icicles"].includes(value.type)
      );
  }
}

export function validParticles(weather: Record<string, unknown>) {
  return (
    weather.type === "snow" &&
    [
      "windLimit",
      "windPeriod",
      "windHold",
      "windCalm",
      "windStrong",
      "gustMin",
      "swirlMin",
      "windScaleMin",
      "gustDurationMin",
      "gustDuration",
      "gustIntervalMin",
      "gustInterval",
      "windScale",
      "gusts",
      "swirl",
      "sway",
      "spin",
      "haze",
      "fogScale",
      "turbulence",
      "drift",
    ].every((key) => weather[key] === undefined || Number.isFinite(weather[key])) &&
    [weather.dynamicWind, weather.variableWind, weather.particlesEnabled, weather.fogEnabled].every(
      (v) => v === undefined || typeof v === "boolean",
    ) &&
    (weather.fogMode === undefined || weather.fogMode === "fog" || weather.fogMode === "mist") &&
    Array.isArray(weather.colors) &&
    weather.colors.every((c) => typeof c === "string") &&
    [weather.density, weather.size, weather.speed, weather.wind, weather.jitter].every(
      Number.isFinite,
    )
  );
}

function coordinates(value: unknown, path = false) {
  return (
    value === undefined ||
    (Array.isArray(value) &&
      value.every(
        (pt) =>
          Array.isArray(pt) &&
          (pt.length === 2 || (path && pt.length === 3)) &&
          pt.every(Number.isFinite),
      ))
  );
}

function validFrame({ pads, referenceSize: size }: Record<string, unknown>) {
  return (
    (pads === undefined ||
      (Array.isArray(pads) &&
        pads.length === 4 &&
        pads.every((n) => Number.isFinite(n) && n >= 0))) &&
    (size === undefined ||
      (isRecord(size) &&
        [size.w, size.h].every((n) => typeof n === "number" && Number.isFinite(n) && n > 0)))
  );
}

function isCanvasWidget(value: unknown): value is CanvasWidget {
  return (
    isRecord(value) &&
    value.type === "canvas" &&
    validFrame(value) &&
    typeof value.id === "string" &&
    Array.isArray(value.layers) &&
    value.layers.every(
      (layer) =>
        isRecord(layer) &&
        typeof layer.id === "string" &&
        ((layer.type === "snow" &&
          validParticles(layer) &&
          coordinates(layer.clipPath) &&
          validMasks(layer.cutouts)) ||
          (layer.type === undefined &&
            coordinates(layer.points, true) &&
            Array.isArray(layer.effects) &&
            layer.effects.every(validDecoration))),
    ) &&
    new Set(value.layers.map((layer) => layer.id)).size === value.layers.length
  );
}

export function isWidgetConfig(value: unknown): value is WidgetConfig {
  return supportsDecorations(value) && isCanvasWidget(value);
}
