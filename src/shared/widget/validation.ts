import { supportsDecorations } from "../decoration-format.js";
import { validMasks } from "./cutouts.js";
import { validEffectFields, validParticles } from "./effect-fields.js";
import { isRecord } from "./guards.js";
import { isLighting, isLightingPatch } from "./lighting.js";
import { isNeon, isNeonSection } from "./neon.js";
import type { DecorEffect, WidgetConfig } from "./schema.js";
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
