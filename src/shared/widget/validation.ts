import * as v from "valibot";
import { supportsDecorations, versioned } from "../decoration-format.js";
import { masks } from "./cutouts.js";
import { validEffectFields, validParticles } from "./effect-fields.js";
import { bounded, isRecord, pivotFields, pointList, positiveNumber, record } from "./guards.js";
import { isLighting, isLightingPatch } from "./lighting.js";
import { isNeon, isNeonSection } from "./neon.js";
import type { CanvasLayer, DecorEffect, FramePads, PathPoint, WidgetConfig } from "./schema.js";
import { isTextures } from "./textures.js";

export { isRecord, validEffectFields, validParticles };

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

const flag = v.optional(v.boolean());
const extent = bounded(1, Number.MAX_SAFE_INTEGER);
const pixelFrame = v.optional(record({ width: extent, height: extent }));

const rotationFrame = v.optional(record({ ...pivotFields, aspect: positiveNumber }));

const track = record({
  id: v.string(),
  pixelFrame,
  rotationFrame,
  kind: v.optional(v.literal("path")),
  visible: flag,
  editableContour: flag,
  closed: flag,
  smooth: flag,
  points: v.optional(
    v.custom<PathPoint[]>(
      (value) =>
        Array.isArray(value) &&
        value.every(
          (p) => Array.isArray(p) && (p.length === 2 || p.length === 3) && p.every(Number.isFinite),
        ),
    ),
  ),
  effects: v.array(v.custom<DecorEffect>(validDecoration)),
});

const snow = record({
  id: v.string(),
  pixelFrame,
  rotationFrame,
  clipPath: v.optional(pointList(0)),
  cutouts: masks,
});

function validLayer(value: unknown): value is CanvasLayer {
  if (!isRecord(value)) return false;
  if (value.type === "snow") return v.is(snow, value) && validParticles(value);
  return value.type === undefined && v.is(track, value);
}

function validLayers(value: unknown): boolean {
  if (!Array.isArray(value)) return false;
  const ids = new Set<string>();
  for (const layer of value) {
    if (!validLayer(layer) || ids.has(layer.id)) return false;
    ids.add(layer.id);
  }

  return true;
}

const widget = record({
  type: v.literal("canvas"),
  id: v.string(),
  pads: v.optional(
    v.custom<FramePads>(
      (value) =>
        Array.isArray(value) &&
        value.length === 4 &&
        value.every((n) => Number.isFinite(n) && n >= 0),
    ),
  ),
  referenceSize: v.optional(record({ w: positiveNumber, h: positiveNumber })),
  layers: v.custom<CanvasLayer[]>(validLayers),
});

export type TrackFields = v.InferOutput<typeof track>;
export type SnowFields = v.InferOutput<typeof snow>;
export type CanvasFields = v.InferOutput<typeof widget>;

export function isWidgetConfig(value: unknown): value is WidgetConfig {
  return supportsDecorations(value) && v.is(widget, value);
}

export function readWidgetConfig(value: unknown): WidgetConfig | null {
  return isWidgetConfig(value) ? versioned(value) : null;
}
