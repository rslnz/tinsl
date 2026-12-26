import { supportsDecorations } from "../decoration-format.js";
import { validMasks } from "./cutouts.js";
import { isRecord } from "./guards.js";
import { isLighting, isLightingPatch } from "./lighting.js";
import { isNeon, isNeonSection } from "./neon.js";
import { blinkModes, type DecorEffect, type WidgetConfig } from "./schema.js";
import { isTextures } from "./textures.js";

const POOL_KEYS = ["colors", "assets", "bulbShapes", "flakeShapes", "poolOrder"] as const;
const EFFECT_STRING_KEYS = [
  "wireColor",
  "hazeColor",
  "mountDirection",
  "fringeMix",
  "fringeAlign",
  "bulbOrientation",
  "blinkTarget",
  "waveOrigin",
  "mounting",
  "wireStyle",
  "wireShape",
  "shapeMode",
  "colorMode",
] as const;

const EFFECT_NUMBER_KEYS = [
  "seed",
  "size",
  "spacing",
  "savedSag",
  "mountHeight",
  "mountLength",
  "strandWidth",
  "overhang",
  "fringeBulbs",
  "glow",
  "spansCount",
  "sag",
  "interval",
  "wireOpacity",
  "itemCount",
  "jitter",
  "cycles",
  "depth",
  "fullness",
  "sparkle",
  "blinkSmooth",
  "blinkDuty",
  "blinkAngle",
  "opacity",
] as const;
const PARTICLE_OPT_NUMBERS = [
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
] as const;

export { isRecord };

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

function validLightOptions(value: Record<string, unknown>): boolean {
  return (
    (value.kind === undefined || value.kind === "bulbs" || value.kind === "tinsel") &&
    (value.blinkDir === undefined || value.blinkDir === "left" || value.blinkDir === "right") &&
    [value.blinkMode, value.savedMotion].every(
      (mode) => mode === undefined || blinkModes.some((entry) => entry === mode),
    )
  );
}

function validPools(value: Record<string, unknown>): boolean {
  for (const key of POOL_KEYS) {
    const list = value[key];
    if (
      list !== undefined &&
      (!Array.isArray(list) || !list.every((item) => typeof item === "string"))
    )
      return false;
  }

  return true;
}

function validEffectParams(value: Record<string, unknown>): boolean {
  for (const key of EFFECT_STRING_KEYS) {
    if (value[key] !== undefined && typeof value[key] !== "string") return false;
  }

  for (const key of EFFECT_NUMBER_KEYS) {
    if (value[key] !== undefined && !Number.isFinite(value[key])) return false;
  }

  return value.visible === undefined || typeof value.visible === "boolean";
}

export function validEffectFields(value: Record<string, unknown>): boolean {
  return validLightOptions(value) && validPools(value) && validEffectParams(value);
}

function validSections({ zoneRuns, segmentOverrides }: Record<string, unknown>): boolean {
  if (!validZoneRuns(zoneRuns)) return false;
  if (segmentOverrides === undefined) return true;
  return (
    isRecord(segmentOverrides) &&
    Object.values(segmentOverrides).every(
      (part) =>
        isRecord(part) &&
        validEffectFields(part) &&
        (part.lighting === undefined || isLightingPatch(part.lighting)) &&
        (part.neon === undefined || isNeonSection(part.neon)),
    )
  );
}

const effectChecks = {
  garland: () => true,
  tinsel: () => true,
  cap: () => true,
  icicles: () => true,
  lighting: (effect) => isLighting(effect.lighting),
  neon: (effect) => isNeon(effect.neon),
  textures: (effect) => isTextures(effect.textures),
} satisfies Record<DecorEffect["type"], (effect: Record<string, unknown>) => boolean>;

function validDecorationType(value: Record<string, unknown>): boolean {
  const { type } = value;
  if (typeof type !== "string" || !Object.hasOwn(effectChecks, type)) return false;
  return effectChecks[type as DecorEffect["type"]](value);
}

export function validDecoration(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    validEffectFields(value) &&
    validSections(value) &&
    validDecorationType(value)
  );
}

export function validParticles(weather: Record<string, unknown>): boolean {
  return (
    weather.type === "snow" &&
    PARTICLE_OPT_NUMBERS.every(
      (key) => weather[key] === undefined || Number.isFinite(weather[key]),
    ) &&
    [weather.dynamicWind, weather.variableWind, weather.particlesEnabled, weather.fogEnabled].every(
      (v) => v === undefined || typeof v === "boolean",
    ) &&
    (weather.fogMode === undefined || weather.fogMode === "fog" || weather.fogMode === "mist") &&
    validEffectFields(weather) &&
    Array.isArray(weather.colors) &&
    [weather.density, weather.size, weather.speed, weather.wind, weather.jitter].every(
      Number.isFinite,
    )
  );
}

function validPoints(value: unknown, path = false): boolean {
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

function validFrame({ pads, referenceSize: size }: Record<string, unknown>): boolean {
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

export function isWidgetConfig(value: unknown): value is WidgetConfig {
  return (
    supportsDecorations(value) &&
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
          validPoints(layer.clipPath) &&
          validMasks(layer.cutouts)) ||
          (layer.type === undefined &&
            (layer.kind === undefined || layer.kind === "path") &&
            [layer.visible, layer.editableContour, layer.closed, layer.smooth].every(
              (field) => field === undefined || typeof field === "boolean",
            ) &&
            validPoints(layer.points, true) &&
            Array.isArray(layer.effects) &&
            layer.effects.every(validDecoration))),
    ) &&
    new Set(value.layers.map((layer) => layer.id)).size === value.layers.length
  );
}
