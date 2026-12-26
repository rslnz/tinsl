import { SNOW_DEFAULTS } from "../widget/atmosphere-presets.js";
import { createAtmosphereLayer, createEffect, type DecorEffect } from "../widget/schema.js";
import type { Edge, Style } from "./scene.js";

export type Kind = Exclude<DecorEffect["type"], "garland"> | "lights" | "snow";

export const kinds = {
  lights: "Lights",
  neon: "Neon",
  tinsel: "Tinsel",
  cap: "Snow cap",
  icicles: "Icicles",
  snow: "Atmosphere",
  lighting: "Lighting",
  textures: "Textures",
} satisfies Record<Kind, string>;

export const placementDefaults = {
  lights: { edge: "Around", offset: 24, area: false },
  neon: { edge: "Around", offset: 24, area: false },
  tinsel: { edge: "Around", offset: 24, area: false },
  cap: { edge: "Top", offset: 24, area: false },
  icicles: { edge: "Top", offset: 24, area: false },
  snow: { edge: "Top", offset: 0, area: true },
  lighting: { edge: "Around", offset: 0, area: false },
  textures: { edge: "Around", offset: 0, area: true },
} satisfies Record<Kind, { edge: Edge; offset: number; area: boolean }>;

type OutlineKind = {
  [K in Kind]: (typeof placementDefaults)[K]["area"] extends false ? K : never;
}[Kind];

export function needsArea(kind: Kind): boolean {
  return placementDefaults[kind].area;
}

export function supportsZones(style: Style | undefined): style is Style & { kind: OutlineKind } {
  return !!style && !needsArea(style.kind);
}

export function isWeather(kind: Kind) {
  return kind === "snow";
}

const effectDefaults = {
  lights: () => ({
    ...createEffect("garland"),
    size: 24,
    spacing: 48,
    glow: 60,
    wireColor: "#634431",
    sag: 0,
    blinkMode: "wave",
    cycles: 24,
    depth: 70,
    colors: ["#ffbd57", "#ffe8ac", "#ff8155"],
    bulbShapes: ["classic", "round"],
  }),
  tinsel: () => ({
    ...createEffect("tinsel"),
    size: 28,
    colors: ["#338768", "#a4d599", "#efcf74"],
    sag: 0,
    sparkle: 40,
  }),
  cap: () => ({ ...createEffect("cap"), size: 24, colors: ["#f5fbff"] }),
  icicles: () => ({
    ...createEffect("icicles"),
    size: 60,
    itemCount: 24,
    sparkle: 40,
    colors: ["#bde9ff"],
  }),
  neon: () => createEffect("neon"),
  lighting: () => createEffect("lighting"),
  textures: () => createEffect("textures"),
  snow: () => createEffect("garland"),
} satisfies Record<Kind, () => DecorEffect>;

export function styleFor(kind: Kind): Style {
  const effect = effectDefaults[kind]();

  const weather = {
    ...createAtmosphereLayer("particles"),
    ...SNOW_DEFAULTS,
    colors: [...SNOW_DEFAULTS.colors],
    flakeShapes: [...SNOW_DEFAULTS.flakeShapes],
  };

  return { effect, weather, kind };
}
