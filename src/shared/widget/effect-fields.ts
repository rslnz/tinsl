import * as v from "valibot";
import { finiteNumber, validPatch } from "./guards.js";
import { blinkModes } from "./schema.js";

const numberField = v.optional(finiteNumber);
const flag = v.optional(v.boolean());
const text = v.optional(v.string());
const strings = v.array(v.string());
const pool = v.optional(strings);
const blink = v.optional(v.picklist(blinkModes));

const shared = {
  visible: flag,
  colors: pool,
  assets: pool,
  poolOrder: pool,
  shapeMode: text,
  colorMode: text,
  size: numberField,
  jitter: numberField,
  glow: numberField,
  seed: numberField,
};

const atmosphere = {
  flakeShapes: pool,
  opacity: numberField,
  hazeColor: text,
};

// Stored values historically allow arbitrary strings for several editor choices.
// The editor narrows those fields in EffectParams and AtmosphereLayer.
const fields = v.object({
  ...shared,
  ...atmosphere,
  kind: v.optional(v.picklist(["bulbs", "tinsel"])),
  bulbShapes: pool,
  blinkDir: v.optional(v.picklist(["left", "right"])),
  blinkMode: blink,
  savedMotion: blink,
  ...v.entriesFromList(
    [
      "wireColor",
      "mountDirection",
      "fringeMix",
      "fringeAlign",
      "bulbOrientation",
      "blinkTarget",
      "waveOrigin",
      "mounting",
      "wireStyle",
      "wireShape",
    ],
    text,
  ),
  ...v.entriesFromList(
    [
      "spacing",
      "savedSag",
      "mountHeight",
      "mountLength",
      "strandWidth",
      "overhang",
      "fringeBulbs",
      "spansCount",
      "sag",
      "interval",
      "wireOpacity",
      "itemCount",
      "cycles",
      "depth",
      "fullness",
      "sparkle",
      "blinkSmooth",
      "blinkDuty",
      "blinkAngle",
    ],
    numberField,
  ),
});

const weather = v.object({
  ...shared,
  ...atmosphere,
  type: v.literal("snow"),
  colors: strings,
  size: finiteNumber,
  density: finiteNumber,
  speed: finiteNumber,
  wind: finiteNumber,
  jitter: finiteNumber,
  dynamicWind: flag,
  variableWind: flag,
  particlesEnabled: flag,
  fogEnabled: flag,
  fogMode: v.optional(v.picklist(["fog", "mist"])),
  ...v.entriesFromList(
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
    ],
    numberField,
  ),
});

export type EffectFields = Omit<v.InferOutput<typeof fields>, keyof typeof atmosphere>;
export type WeatherFields = v.InferOutput<typeof weather>;

const particles = v.object({ ...fields.entries, ...weather.entries });

export function validEffectFields(value: Record<string, unknown>): boolean {
  // A custom prototype can supply fields outside a sparse patch's own keys.
  if (Object.getPrototypeOf(value) !== Object.prototype) return v.is(fields, value);
  return validPatch(value, fields.entries, true);
}

export function validParticles(value: Record<string, unknown>): boolean {
  return v.is(particles, value);
}
