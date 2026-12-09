import {
  type AtmosphereWidget,
  createDefaultAppState,
  createEffect,
  createTrack,
  type DecorEffect,
  type DecorTrack,
  type EditorAppState,
  type PathPoint,
} from "@tinsl/shared";
import type { ShapeOption } from "../ui/shape-pool-editor.js";

export const BULB_SHAPE_OPTIONS: readonly ShapeOption[] = [
  { id: "classic", label: "Classic Bulb" },
  { id: "round", label: "Globe" },
  { id: "star", label: "Star" },
  { id: "icicle", label: "Icicle" },
  { id: "snowflake", label: "Snowflake" },
  { id: "lantern", label: "Lantern" },
  { id: "stocking", label: "Stocking" },
  { id: "candycane", label: "Candy Cane" },
  { id: "candy", label: "Candy" },
  { id: "tree", label: "Tree" },
  { id: "gingerbread", label: "Gingerbread" },
  { id: "gift", label: "Gift" },
  { id: "bell", label: "Bell" },
  { id: "snowman", label: "Snowman" },
  { id: "mitten", label: "Mitten" },
  { id: "flag", label: "Pennant Flag" },
];

export const FLAKE_SHAPE_OPTIONS: readonly ShapeOption[] = [
  { id: "dot", label: "Snow Dot" },
  { id: "snowflake", label: "Snowflake" },
  { id: "crystal", label: "Ice Crystal" },
  { id: "rain", label: "Raindrop" },
  { id: "confetti", label: "Confetti" },
  { id: "petal", label: "Petal" },
  { id: "leaf", label: "Leaf" },
  { id: "ember", label: "Ember" },
  { id: "dust", label: "Dust Mote" },
  { id: "sand", label: "Sand Grain" },
  { id: "bubble", label: "Bubble" },
  { id: "star", label: "Star" },
  { id: "sparkle", label: "Sparkle" },
  { id: "heart", label: "Heart" },
];

export const SIDE_LABELS = ["Top", "Right", "Bottom", "Left"] as const;

export interface AtmoPreset {
  id: string;
  label: string;
  shapeIcon: string;
  patch: Partial<AtmosphereWidget>;
}

export const ATMO_PRESETS: readonly AtmoPreset[] = [
  {
    id: "snow",
    label: "Snow",
    shapeIcon: "snowflake",
    patch: {
      flakeShapes: ["dot", "snowflake"],
      colors: ["#ffffff", "#eef6ff", "#d8ecff"],
      density: 120,
      size: 8,
      speed: 55,
      wind: 12,
      gusts: 15,
      swirl: 10,
      sway: 55,
      spin: 35,
      windLines: false,
      glow: 25,
      opacity: 92,
      jitter: 55,
    },
  },
  {
    id: "blizzard",
    label: "Blizzard",
    shapeIcon: "crystal",
    patch: {
      flakeShapes: ["dot", "crystal"],
      colors: ["#ffffff", "#dff1ff", "#b8dcff"],
      density: 320,
      size: 6,
      speed: 140,
      wind: 320,
      gusts: 75,
      swirl: 65,
      sway: 45,
      spin: 70,
      windLines: true,
      glow: 20,
      opacity: 90,
      jitter: 65,
    },
  },
  {
    id: "rain",
    label: "Rain",
    shapeIcon: "rain",
    patch: {
      flakeShapes: ["rain"],
      colors: ["#d0ebff", "#a5d8ff", "#74c0fc"],
      density: 260,
      size: 16,
      speed: 520,
      wind: 60,
      gusts: 30,
      swirl: 0,
      sway: 5,
      spin: 0,
      windLines: false,
      glow: 10,
      opacity: 75,
      jitter: 40,
    },
  },
  {
    id: "sakura",
    label: "Sakura",
    shapeIcon: "petal",
    patch: {
      flakeShapes: ["petal"],
      colors: ["#fff0f5", "#ffc2d1", "#ff8fab", "#ffb3c6"],
      density: 75,
      size: 13,
      speed: 45,
      wind: 55,
      gusts: 35,
      swirl: 30,
      sway: 80,
      spin: 65,
      windLines: false,
      glow: 10,
      opacity: 95,
      jitter: 50,
    },
  },
  {
    id: "leaves",
    label: "Leaves",
    shapeIcon: "leaf",
    patch: {
      flakeShapes: ["leaf"],
      colors: ["#e87a35", "#d9480f", "#f59f00", "#c92a2a"],
      density: 55,
      size: 18,
      speed: 65,
      wind: 85,
      gusts: 50,
      swirl: 45,
      sway: 85,
      spin: 75,
      windLines: false,
      glow: 0,
      opacity: 95,
      jitter: 55,
    },
  },
  {
    id: "confetti",
    label: "Confetti",
    shapeIcon: "confetti",
    patch: {
      flakeShapes: ["confetti"],
      colors: ["#ff5c8a", "#ffd166", "#06d6a0", "#4cc9f0", "#b5179e"],
      density: 110,
      size: 12,
      speed: 85,
      wind: 20,
      gusts: 20,
      swirl: 25,
      sway: 70,
      spin: 90,
      windLines: false,
      glow: 10,
      opacity: 100,
      jitter: 45,
    },
  },
  {
    id: "embers",
    label: "Embers",
    shapeIcon: "ember",
    patch: {
      flakeShapes: ["ember"],
      colors: ["#fff3b0", "#ff9f1c", "#ff595e", "#ffbf69"],
      density: 95,
      size: 8,
      speed: -75,
      wind: 28,
      gusts: 40,
      swirl: 45,
      sway: 60,
      spin: 20,
      windLines: false,
      glow: 85,
      opacity: 95,
      jitter: 65,
    },
  },
  {
    id: "dust",
    label: "Dust",
    shapeIcon: "dust",
    patch: {
      flakeShapes: ["dust"],
      colors: ["#fff3c4", "#ffe8a3", "#ffffff"],
      density: 85,
      size: 7,
      speed: -8,
      wind: 10,
      gusts: 10,
      swirl: 25,
      sway: 45,
      spin: 15,
      windLines: false,
      glow: 60,
      opacity: 70,
      jitter: 65,
    },
  },
  {
    id: "bubbles",
    label: "Bubbles",
    shapeIcon: "bubble",
    patch: {
      flakeShapes: ["bubble"],
      colors: ["#d0ebff", "#e5dbff", "#c5f6fa"],
      density: 45,
      size: 20,
      speed: -55,
      wind: 8,
      gusts: 15,
      swirl: 20,
      sway: 65,
      spin: 0,
      windLines: false,
      glow: 15,
      opacity: 85,
      jitter: 60,
    },
  },
];

export function makeCirclePoints(count = 12, radius = 0.32): PathPoint[] {
  const pts: PathPoint[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i * Math.PI * 2) / count - Math.PI / 2;
    pts.push([
      Number((0.5 + Math.cos(a) * radius).toFixed(4)),
      Number((0.5 + Math.sin(a) * radius).toFixed(4)),
    ]);
  }
  return pts;
}

export function createTrackPreset(preset: "line" | "frame" | "circle"): DecorTrack {
  if (preset === "frame") {
    const track = createTrack("edges", "Frame");
    track.effects = [createEffect("garland")];
    return track;
  }
  if (preset === "circle") {
    const track = createTrack("path", "Circle");
    track.points = makeCirclePoints();
    track.closed = true;
    track.smooth = true;
    track.effects = [createEffect("garland")];
    return track;
  }
  const track = createTrack("path", "Top Line");
  track.points = [
    [0.06, 0.14],
    [0.94, 0.14],
  ];
  track.effects = [createEffect("garland")];
  return track;
}

export function createEffectPreset(kind: "lights" | "tinsel" | "cap" | "icicles"): DecorEffect {
  if (kind === "tinsel") {
    const eff = createEffect("garland");
    eff.kind = "tinsel";
    eff.size = 24;
    eff.colors = ["#2d6a4f", "#40916c", "#95d5b2"];
    eff.sparkle = 45;
    eff.fullness = 105;
    return eff;
  }
  if (kind === "cap") return createEffect("cap");
  if (kind === "icicles") return createEffect("icicles");
  return createEffect("garland");
}

export function makeDefaultEditorApp(): EditorAppState {
  const base = createDefaultAppState();
  base.size = { w: 1280, h: 720 };
  base.widgets.decor.tracks = [createTrackPreset("line")];
  return base;
}
