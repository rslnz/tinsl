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

export interface EffectParams {
  kind?: GarlandKind;
  visible?: boolean;
  size?: number;
  overhang?: number;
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
  name?: string;
  visible?: boolean;
}

export type CanvasLayer = DecorTrack | AtmosphereLayer;

export interface CanvasWidget {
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

export interface EditorAppState {
  activeWidgetId: string;
  widgets: EditorWidget[];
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

export const SNOW_COLOR_PRESETS: readonly ColorPreset[] = [
  ["Snow", ["#ffffff", "#eef6ff", "#d8ecff"]],
  ["Rain", ["#d0ebff", "#a5d8ff", "#74c0fc"]],
  ["Confetti", ["#ff5c8a", "#ffd166", "#06d6a0", "#4cc9f0", "#b5179e"]],
  ["Gold", ["#fff3c4", "#ffd166", "#f4b942", "#d99b26"]],
  ["Sakura", ["#fff0f5", "#ffc2d1", "#ff8fab", "#ffb3c6"]],
  ["Embers", ["#fff3b0", "#ff9f1c", "#ff595e", "#ffbf69"]],
];

export const GARLAND_ALL_KEYS: readonly (keyof EffectParams)[] = [
  "kind",
  "colors",
  "colorMode",
  "shapeMode",
  "bulbShapes",
  "assets",
  "poolOrder",
  "size",
  "itemCount",
  "sag",
  "spansCount",
  "wireStyle",
  "wireShape",
  "wireColor",
  "wireOpacity",
  "fringePct",
  "fringeBulbs",
  "fringeMix",
  "fringeAlign",
  "glow",
  "blinkMode",
  "blinkSmooth",
  "blinkDuty",
  "blinkDir",
  "blinkAngle",
  "blinkTarget",
  "cycles",
  "depth",
  "fullness",
  "sparkle",
  "jitter",
  "seed",
];

export const GARLAND_STYLE_KEYS: readonly (keyof EffectParams)[] = [
  "kind",
  "colors",
  "colorMode",
  "shapeMode",
  "bulbShapes",
  "assets",
  "poolOrder",
  "size",
  "glow",
  "blinkMode",
  "blinkSmooth",
  "blinkDuty",
  "blinkDir",
  "blinkAngle",
  "blinkTarget",
  "cycles",
  "depth",
  "fullness",
  "sparkle",
  "jitter",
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
    assets: [],
    seed: 0,
  };
}

export function createRandomGarland(trackKind: TrackKind = "path"): DecorEffect {
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)] as T;
  const eff = createEffect("garland", true);
  const preset = pick(COLOR_PRESETS);

  eff.colors = [...preset[1]];
  eff.bulbShapes = [pick(["classic", "round", "star", "icicle", "lantern"] as const)];
  eff.size = 16 + Math.floor(Math.random() * 5);
  eff.itemCount =
    trackKind === "edges" ? 32 + Math.floor(Math.random() * 9) : 18 + Math.floor(Math.random() * 7);
  eff.sag = 0;
  eff.spansCount = trackKind === "edges" ? 2 : 1;
  eff.blinkMode = pick(["wave", "alternate", "random"] as const);
  eff.seed = 1 + Math.floor(Math.random() * 99);

  return eff;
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

export function createEditorWidget(id: string): EditorWidget {
  return {
    id,
    name: "Widget",
    config: { id, type: "canvas", layers: [] },
    size: { w: 1920, h: 1080 },
    allowOverflow: false,
  };
}

export function createDefaultAppState(id: string): EditorAppState {
  return {
    activeWidgetId: id,
    widgets: [createEditorWidget(id)],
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
