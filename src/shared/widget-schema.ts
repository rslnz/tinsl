export const MAX_POOL_ITEMS = 7;

export const CONTOUR_LIGHT_SPACING = { min: 8, max: 240, initial: 40 } as const;

export type Point2D = [number, number];

export type PathPoint = [number, number] | [number, number, number];

export type FramePads = [number, number, number, number];

export type TrackKind = "edges" | "path" | "bar";

export type EffectType = "garland" | "cap" | "icicles" | "fringe" | "tinsel";

export type GarlandKind = "bulbs" | "tinsel" | "fringe";

export type ColorOrderMode = "seq" | "random";

export type WireStyle = "single" | "double" | "braid" | "none" | "wave";

export type WireShape = "straight" | "wave" | "zigzag";

export type BlinkMode =
  | "off"
  | "wave"
  | "chase"
  | "strobe"
  | "breathe"
  | "sync"
  | "alternate"
  | "sparkle"
  | "random";

export type BlinkDir = "right" | "left" | "down" | "up" | "diag";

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
  waveOrigin?: "contour" | "zone";
  savedSag?: number;
  savedMotion?: BlinkMode;
  kind?: GarlandKind;
  visible?: boolean;
  size?: number;
  overhang?: number;
  mounting?: LightMounting;
  mountDirection?: StrandDirection;
  mountLength?: number;
  strandWidth?: number;
  bulbOrientation?: BulbOrientation;
  fringePct?: number;
  fringeLen?: number;
  spacing?: number;
  fringeBulbs?: number;
  fringeMix?: FringeMix;
  fringeAlign?: FringeAlign;
  bulbShape?: string;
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
  color?: string;
  colors?: string[];
  colorMode?: ColorOrderMode;
  asset?: string;
  assets?: string[];
  seed?: number;
}

export interface DecorEffect extends EffectParams {
  id: string;
  type: EffectType;
  name?: string;
  sideOverrides?: Record<string, EffectParams>;
  curveGroups?: number[];
  zoneRuns?: import("./zones.js").ZoneRuns;
  segmentOverrides?: Record<string, EffectParams>;
  // Legacy per-effect track fields from pre-tracks decor/frame URLs
  attach?: TrackKind;
  edges?: number;
  corners?: Point2D[];
  points?: PathPoint[];
  closed?: boolean;
  smooth?: boolean;
  angle?: number;
}

export interface DecorTrack {
  id: string;
  kind: TrackKind;
  attach?: TrackKind;
  name?: string;
  visible?: boolean;
  edges?: number;
  corners?: Point2D[];
  keepPerimeterLayout?: boolean;
  editableContour?: boolean;
  closed?: boolean;
  smooth?: boolean;
  angle?: number;
  points?: PathPoint[];
  effects: DecorEffect[];
}

export interface DecorWidget {
  id: string;
  type: "decor" | "frame";
  pad?: number;
  pads?: FramePads;
  tracks: DecorTrack[];
  effects?: DecorEffect[];
}

export interface LineWidget {
  id?: string;
  type: "line";
  pad?: number;
  shape?: "path" | "bar";
  points?: PathPoint[];
  angle?: number;
  effects?: DecorEffect[];
}

export interface AtmosphereWidget {
  id: string;
  type: "snow";
  density: number;
  size: number;
  speed: number;
  wind: number;
  gusts?: number;
  swirl?: number;
  sway?: number;
  spin?: number;
  windLines?: boolean;
  haze?: number;
  windStreaks?: number;
  hazeColor?: string;
  glow?: number;
  opacity?: number;
  jitter: number;
  flakeShapes?: string[];
  shapeMode?: ColorOrderMode;
  poolOrder?: string[];
  color?: string;
  colors: string[];
  colorMode?: ColorOrderMode;
  asset?: string;
  assets?: string[];
  seed?: number;
}

export interface AtmosphereLayer extends AtmosphereWidget {
  clipPath?: Point2D[];
  name?: string;
  visible?: boolean;
}

export type CanvasLayer = DecorTrack | AtmosphereLayer;

export interface CanvasWidget {
  referenceSize?: StageSize;
  id: string;
  type: "canvas";
  layers: CanvasLayer[];
  pads?: FramePads;
}

export function isDecorTrack(layer: CanvasLayer): layer is DecorTrack {
  return !("type" in layer);
}

export type WidgetConfig = CanvasWidget | DecorWidget | LineWidget | AtmosphereWidget;

export interface StageSize {
  w: number;
  h: number;
}

export interface EditorWidget {
  id: string;
  name: string;
  config: CanvasWidget;
  size: StageSize;
  allowOverflow: boolean;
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

export function shortId(prefix: string): string {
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

export function createEffect(
  type: "garland" | "tinsel" | "cap" | "icicles",
  enabled = true,
): DecorEffect {
  const def = EFFECT_DEFAULTS[type];
  const isTinsel = type === "tinsel";

  return {
    id: shortId(def.prefix),
    type: isTinsel ? "garland" : type,
    kind: isTinsel ? "tinsel" : type === "garland" ? "bulbs" : undefined,
    visible: enabled,
    size: def.size,
    overhang: 35,
    fringePct: 0,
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

export function createTrack(kind: TrackKind = "path", name?: string): DecorTrack {
  return {
    id: shortId("t"),
    kind,
    name,
    visible: true,
    edges: 15,
    corners: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    closed: false,
    points: [
      [0, 0],
      [1, 0],
    ],
    effects: [],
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

export function isCanvasWidget(value: unknown): value is CanvasWidget {
  return (
    isRecord(value) &&
    value.type === "canvas" &&
    typeof value.id === "string" &&
    Array.isArray(value.layers) &&
    value.layers.every(
      (layer) =>
        isRecord(layer) &&
        typeof layer.id === "string" &&
        (layer.type === "snow" ||
          (layer.type === undefined &&
            Array.isArray(layer.effects) &&
            layer.effects.every(isRecord))),
    ) &&
    new Set(value.layers.map((layer) => layer.id)).size === value.layers.length
  );
}

export function isWidgetConfig(value: unknown): value is WidgetConfig {
  if (!isRecord(value)) {
    return false;
  }

  return (
    isCanvasWidget(value) ||
    value.type === "decor" ||
    value.type === "frame" ||
    value.type === "line" ||
    value.type === "snow"
  );
}
