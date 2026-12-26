import * as v from "valibot";
import { masks } from "./cutouts.js";
import { bounded, hexColor, isRecord } from "./guards.js";

export const TEXTURE_PROFILES = [
  { value: "frost", label: "Frost crystals", color: "#cbeaf6" },
  { value: "ice", label: "Ice clusters", color: "#acdff2" },
  { value: "fog", label: "Condensation fog", color: "#dcecf2" },
  { value: "dust", label: "Dust", color: "#d5cbb5" },
  { value: "scratches", label: "Scratches", color: "#e2e5e9" },
] as const;

export const TEXTURE_COVERAGE = [
  { value: "whole", label: "Whole shape" },
  { value: "edges", label: "All edges" },
  { value: "top", label: "Top" },
  { value: "right", label: "Right" },
  { value: "bottom", label: "Bottom" },
  { value: "left", label: "Left" },
  { value: "corners", label: "Corners" },
] as const;

const percent = bounded(0, 100);
const textures = v.object({
  profile: v.picklist(TEXTURE_PROFILES.map(({ value }) => value)),
  coverage: v.picklist(TEXTURE_COVERAGE.map(({ value }) => value)),
  scale: bounded(25, 300),
  opacity: percent,
  density: percent,
  depth: percent,
  roughness: percent,
  color: hexColor,
  seed: v.pipe(bounded(0, 99999), v.integer()),
  cutouts: masks,
});

export type Textures = v.InferOutput<typeof textures>;

export function defaultTextures(): Textures {
  return {
    profile: "frost",
    coverage: "edges",
    scale: 100,
    opacity: 85,
    density: 55,
    depth: 42,
    roughness: 60,
    color: TEXTURE_PROFILES[0].color,
    seed: 1,
  };
}

export function isTextures(value: unknown): value is Textures {
  return isRecord(value) && v.is(textures, value);
}
