import * as v from "valibot";
import { bounded, hexColor, isRecord, validPatch } from "./guards.js";
import type { DecorEffect } from "./schema.js";

export const MAX_NEON_LINES = 16;

const motions = ["segment", "pulse", "flow", "chase", "flicker", "ignition"] as const;
const percent = bounded(0, 100);
const phase = bounded(0, 99);
const neon = v.object({
  gap: percent,
  phase,
  colorShift: phase,
  reverse: v.optional(v.boolean()),
  start: v.optional(phase),
  lineColors: v.optional(v.pipe(v.array(hexColor), v.maxLength(MAX_NEON_LINES))),
  colorMode: v.picklist(["single", "sections", "gradient"]),
  color: hexColor,
  colors: v.pipe(v.array(hexColor), v.minLength(1), v.maxLength(8)),
  sectionLength: bounded(4, 1000),
  transition: percent,
  width: bounded(1, 80),
  glow: percent,
  brightness: percent,
  strips: v.pipe(bounded(1, MAX_NEON_LINES), v.integer()),
  segmentLength: v.optional(bounded(1, 99)),
  motion: v.picklist(["off", ...motions]),
  savedMotion: v.optional(v.picklist(motions)),
  duration: bounded(0.1, 30),
  frequency: bounded(1, 40),
  depth: percent,
});

export type Neon = v.InferOutput<typeof neon>;

const sectionFields = [
  "width",
  "glow",
  "brightness",
  "color",
  "colors",
  "lineColors",
  "colorMode",
  "sectionLength",
  "transition",
  "colorShift",
] as const;
const section = v.pick(neon, sectionFields);
export type NeonSection = Partial<v.InferOutput<typeof section>>;

export function neonSection(value: Neon): NeonSection {
  return Object.fromEntries(
    sectionFields.filter((key) => value[key] !== undefined).map((key) => [key, value[key]]),
  );
}

export function isNeonSection(value: unknown): value is NeonSection {
  return validPatch(value, section.entries, false);
}

export function defaultNeon(): Neon {
  return {
    gap: 4,
    phase: 0,
    colorMode: "single",
    color: "#ff3e92",
    colors: ["#ff3e92", "#8e64ff", "#54d9ff", "#ffcf42"],
    sectionLength: 88,
    transition: 12,
    width: 12,
    glow: 70,
    colorShift: 25,
    brightness: 85,
    strips: 1,
    motion: "off",
    duration: 3,
    frequency: 15,
    depth: 45,
  };
}

export function isNeon(value: unknown): value is Neon {
  return isRecord(value) && v.is(neon, value);
}

export function neonRadius(value: Neon): number {
  if (!value.glow) return 0;
  return Math.max(1, Math.round(48 * (value.glow / 100) ** 2));
}

export function lineColor(value: Neon, index: number): string {
  return (
    value.lineColors?.[index] ??
    (index === 0 ? value.color : value.colors[index % value.colors.length]) ??
    value.color
  );
}

export function lineColors(value: Neon) {
  return Array.from({ length: value.strips }, (_, index) => lineColor(value, index));
}

export function lineOffset(value: Neon, index: number): number {
  return (index - (value.strips - 1) / 2) * (value.width + value.gap);
}

export function neonReach(value: Neon, layout = value): number {
  // The capped bisector in parallelLine() extends at most sqrt(2 / 0.75) times the offset.
  return Math.ceil(
    value.width / 2 + Math.abs(lineOffset(layout, 0)) * Math.sqrt(2 / 0.75) + neonRadius(value),
  );
}

export const DEFAULT_SEGMENT_LENGTH = 15;

export function sectionBlend(position: number, count: number, closed: boolean, transition: number) {
  const index = Math.floor(position);
  const radius = transition / 200;
  const boundary = Math.round(position);
  if (
    !radius ||
    Math.abs(position - boundary) >= radius ||
    (!closed && (boundary === 0 || boundary === count))
  ) {
    return { from: index, to: index, amount: 0 };
  }

  return {
    from: (boundary + count - 1) % count,
    to: boundary % count,
    amount: 0.5 + (position - boundary) / (2 * radius),
  };
}

export function wrapTurn(value: number): number {
  return value - Math.floor(value);
}

export function cyclicPalette(value: Neon, closed: boolean): boolean {
  return closed || value.motion === "flow" || (value.strips > 1 && value.colorShift > 0);
}

export function colorOffset(neon: Neon, index: number, sections: number): number {
  if (neon.colorMode === "single" || neon.motion === "segment") return 0;
  const cycle = wrapTurn((index * neon.colorShift) / 100);
  const repeat = neon.colorMode === "sections" ? neon.colors.length / sections : 1;
  return wrapTurn(cycle * repeat);
}

export function ignitionDistance(neon: Neon, at: number, closed: boolean): number {
  if (!closed) return neon.reverse ? 1 - at : at;
  const distance = at - (neon.start ?? 0) / 100;
  return wrapTurn(neon.reverse ? -distance : distance);
}

export function neonRate(value: Neon): number {
  if (value.motion === "off") return 0;
  return value.motion === "flicker" ? value.frequency : 1 / value.duration;
}

function isNeonAnimated(value: Neon, point: boolean): boolean {
  if (point && (value.motion === "segment" || (value.motion === "flow" && !value.depth)))
    return false;
  if (value.motion === "off") return false;
  const movingColors =
    value.motion === "flow" && value.colorMode !== "single" && value.colors.length > 1;
  if (value.motion !== "segment" && !movingColors && !value.depth) return false;
  return value.brightness > 0;
}

export function hasNeonMotion(effect: DecorEffect, point: boolean): boolean {
  const base = effect.neon;
  if (!base) return false;
  if (isNeonAnimated(base, point)) return true;

  return (
    !point &&
    Object.values(effect.segmentOverrides ?? {}).some(
      (part) =>
        part.visible !== false && part.neon && isNeonAnimated({ ...base, ...part.neon }, false),
    )
  );
}

export function pointNeon(value: Neon): Neon {
  const allowed = (mode: Neon["motion"] | undefined) => mode === "pulse" || mode === "flicker";
  return {
    ...value,
    strips: 1,
    colorMode: "single",
    motion: allowed(value.motion) ? value.motion : "off",
    savedMotion: allowed(value.savedMotion) ? value.savedMotion : undefined,
  };
}
