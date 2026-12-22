import type { AtmosphereLayer } from "./schema.js";

export const MAX_SPEED = 450;
export const FOG_DEFAULTS = { haze: 60, fogScale: 100, turbulence: 30 };

function finite(value: number | undefined, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function particleDrift(layer: AtmosphereLayer) {
  return Math.min(100, Math.max(0, finite(layer.drift, finite(layer.windStreaks, 0))));
}

export const DEFAULT_FOG_COLOR = "#e6f0fa";
export const WIND_DEFAULTS = {
  gustMin: undefined,
  swirlMin: undefined,
  windScaleMin: 80,
  windScale: 120,
  gustDurationMin: 4,
  gustDuration: 8,
  gustIntervalMin: 2,
  gustInterval: 6,
};

export const GUST_RANGES = [
  ["Strength", "gustMin", "gusts", 0, 100, "%"],
  ["Swirl", "swirlMin", "swirl", 0, 100, "%"],
  ["Scale", "windScaleMin", "windScale", 25, 250, "%"],
  ["Duration", "gustDurationMin", "gustDuration", 1, 20, "s"],
  ["Interval", "gustIntervalMin", "gustInterval", 1, 60, "s"],
] as const;

const rangeDefaults = { ...WIND_DEFAULTS, gusts: 0, swirl: 0 };

export function gustRange(w: AtmosphereLayer, spec: (typeof GUST_RANGES)[number]) {
  const [, low, high, min, max] = spec;
  const upper = Math.max(min, Math.min(max, finite(w[high], rangeDefaults[high])));
  const lower = Math.max(
    min,
    Math.min(upper, finite(w[low], rangeDefaults[low] ?? Math.round(upper * 0.6))),
  );
  return { lower, upper };
}

export const DYNAMIC_DEFAULTS = {
  windLimit: 180,
  windPeriod: 6,
  windHold: 3,
  windCalm: 30,
  windStrong: 20,
};

export function windChances(layer: AtmosphereLayer) {
  const percent = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
  const calm = percent(finite(layer.windCalm, DYNAMIC_DEFAULTS.windCalm));
  const strong = Math.min(
    100 - calm,
    percent(finite(layer.windStrong, DYNAMIC_DEFAULTS.windStrong)),
  );
  return { calm, strong, weak: 100 - calm - strong };
}

export function windSettings(w: AtmosphereLayer) {
  const enabled = w.variableWind !== false;
  return { gusts: enabled ? (w.gusts ?? 0) : 0, swirl: enabled ? (w.swirl ?? 0) : 0 };
}

interface AtmoPreset {
  id: string;
  label: string;
  shapeIcon: string;
  patch: Partial<AtmosphereLayer>;
}

export const SNOW_DEFAULTS = {
  flakeShapes: ["dot", "snowflake"],
  density: 140,
  size: 11,
  speed: 38,
  wind: 12,
  gusts: 45,
  swirl: 35,
  sway: 65,
  spin: 22,
  haze: 0,
  drift: 0,
  glow: 20,
  opacity: 85,
  jitter: 72,
  colors: ["#ffffff", "#e8f2fc", "#cfe2f5"],
};

export const ATMO_PRESETS: readonly AtmoPreset[] = [
  {
    id: "snow",
    label: "Snow",
    shapeIcon: "snowflake",
    patch: SNOW_DEFAULTS,
  },
  {
    id: "sparkles",
    label: "Sparkles",
    shapeIcon: "sparkle",
    patch: {
      flakeShapes: ["star", "sparkle"],
      density: 65,
      size: 15,
      speed: -18,
      wind: 8,
      gusts: 15,
      swirl: 35,
      sway: 60,
      spin: 30,
      haze: 0,
      drift: 0,
      glow: 80,
      opacity: 88,
      jitter: 70,
      colors: ["#fff6d6", "#ffe39f", "#ffd16b"],
    },
  },
  {
    id: "blizzard",
    label: "Blizzard",
    shapeIcon: "blizzard",
    patch: {
      flakeShapes: ["dot", "snowflake"],
      density: 420,
      size: 9,
      speed: 175,
      wind: 340,
      gusts: 80,
      swirl: 55,
      sway: 40,
      spin: 65,
      haze: 55,
      hazeColor: "#ffffff",
      drift: 65,
      glow: 20,
      opacity: 72,
      jitter: 80,
      colors: ["#ffffff", "#e4f0fa", "#c8ddf0"],
    },
  },
  {
    id: "rain",
    label: "Rain",
    shapeIcon: "rain",
    patch: {
      flakeShapes: ["rain"],
      density: 280,
      size: 13,
      speed: 400,
      wind: 60,
      gusts: 25,
      swirl: 0,
      sway: 0,
      spin: 0,
      haze: 20,
      hazeColor: "#e6eef5",
      drift: 0,
      glow: 0,
      opacity: 48,
      jitter: 65,
      colors: ["#e6eef5", "#cfdce8", "#b5c7d9"],
    },
  },
  {
    id: "fog",
    label: "Fog",
    shapeIcon: "fog",
    patch: {
      particlesEnabled: false,
      fogEnabled: true,
      fogMode: "fog",
      haze: 38,
      hazeColor: "#cbd6e2",
      wind: 22,
      gusts: 0,
      swirl: 0,
      drift: 0,
      turbulence: 35,
      opacity: 85,
    },
  },
  {
    id: "confetti",
    label: "Confetti",
    shapeIcon: "confetti",
    patch: {
      flakeShapes: ["confetti"],
      density: 110,
      size: 17,
      speed: 65,
      wind: 10,
      gusts: 20,
      swirl: 25,
      sway: 85,
      spin: 90,
      haze: 0,
      drift: 0,
      glow: 0,
      opacity: 92,
      jitter: 55,
      colors: ["#f25c78", "#f7c948", "#38c697", "#4ba8e8", "#a864d8"],
    },
  },
  {
    id: "petals",
    label: "Petals",
    shapeIcon: "petal",
    patch: {
      flakeShapes: ["petal"],
      density: 80,
      size: 22,
      speed: 34,
      wind: 50,
      gusts: 35,
      swirl: 40,
      sway: 85,
      spin: 55,
      haze: 0,
      drift: 0,
      glow: 0,
      opacity: 85,
      jitter: 65,
      colors: ["#fff5f8", "#ffd6e3", "#f7a8c4", "#f28fb2"],
    },
  },
  {
    id: "embers",
    label: "Embers",
    shapeIcon: "ember",
    patch: {
      flakeShapes: ["ember"],
      density: 100,
      size: 9,
      speed: -110,
      wind: 35,
      gusts: 65,
      swirl: 65,
      sway: 55,
      spin: 0,
      haze: 30,
      drift: 0,
      hazeColor: "#7a7d85",
      glow: 100,
      opacity: 90,
      jitter: 80,
      colors: ["#fff6cc", "#ffbe3b", "#ff7b1a", "#e63917"],
    },
  },
  {
    id: "dust",
    label: "Dust",
    shapeIcon: "dust",
    patch: {
      flakeShapes: ["dust"],
      density: 110,
      size: 6,
      speed: -6,
      wind: 8,
      gusts: 20,
      swirl: 60,
      sway: 45,
      spin: 0,
      haze: 25,
      hazeColor: "#fff7e0",
      drift: 0,
      glow: 20,
      opacity: 45,
      jitter: 80,
      colors: ["#fff7e0", "#f0e2c4", "#ffffff", "#ddd0b4"],
    },
  },
  {
    id: "leaves",
    label: "Leaves",
    shapeIcon: "leaf",
    patch: {
      flakeShapes: ["leaf"],
      density: 60,
      size: 24,
      speed: 42,
      wind: 75,
      gusts: 50,
      swirl: 45,
      sway: 90,
      spin: 65,
      haze: 0,
      drift: 0,
      glow: 0,
      opacity: 88,
      jitter: 60,
      colors: ["#d97724", "#b84a1e", "#e09f3e", "#8f321b", "#c46d2d"],
    },
  },
  {
    id: "sandstorm",
    label: "Sandstorm",
    shapeIcon: "sandstorm",
    patch: {
      flakeShapes: ["sand", "dust"],
      density: 550,
      size: 6,
      speed: 12,
      wind: 260,
      gusts: 80,
      swirl: 75,
      sway: 30,
      spin: 0,
      haze: 75,
      hazeColor: "#e3c598",
      drift: 45,
      glow: 0,
      opacity: 58,
      jitter: 85,
      colors: ["#e3c598", "#cfa36c", "#b8864e", "#c99c66"],
    },
  },
];

export function fogOn(layer: AtmosphereLayer) {
  return layer.fogEnabled ?? (layer.haze ?? 0) > 0;
}
