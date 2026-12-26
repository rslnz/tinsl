import { type CutoutMask, validMasks } from "./cutouts.js";
import { inRange, isHexColor, isRecord } from "./guards.js";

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

export interface Textures {
  profile: (typeof TEXTURE_PROFILES)[number]["value"];
  coverage: (typeof TEXTURE_COVERAGE)[number]["value"];
  scale: number;
  opacity: number;
  density: number;
  depth: number;
  roughness: number;
  color: string;
  seed: number;
  cutouts?: CutoutMask[];
}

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
  if (!isRecord(value)) return false;

  return (
    TEXTURE_PROFILES.some(({ value: profile }) => profile === value.profile) &&
    TEXTURE_COVERAGE.some(({ value: coverage }) => coverage === value.coverage) &&
    inRange(value.scale, 25, 300) &&
    inRange(value.opacity, 0, 100) &&
    inRange(value.density, 0, 100) &&
    inRange(value.depth, 0, 100) &&
    inRange(value.roughness, 0, 100) &&
    inRange(value.seed, 0, 99999) &&
    Number.isInteger(value.seed) &&
    isHexColor(value.color) &&
    validMasks(value.cutouts)
  );
}
