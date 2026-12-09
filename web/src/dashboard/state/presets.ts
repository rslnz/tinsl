import {
  type AtmosphereWidget,
  createDefaultAppState,
  createEffect,
  createRandomGarland,
  createTrack,
  type DecorEffect,
  type DecorGroup,
  type DecorTrack,
  type EditorAppState,
  type PathPoint,
  type StageSize,
  shortId,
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
      density: 120,
      size: 9,
      speed: 55,
      wind: 15,
      gusts: 15,
      swirl: 10,
      sway: 55,
      spin: 35,
      windLines: false,
      glow: 20,
      opacity: 100,
      jitter: 55,
      colors: ["#ffffff", "#eef6ff", "#d8ecff"],
    },
  },
  {
    id: "blizzard",
    label: "Blizzard",
    shapeIcon: "blizzard",
    patch: {
      flakeShapes: ["dot", "snowflake"],
      density: 360,
      size: 8,
      speed: 190,
      wind: 310,
      gusts: 75,
      swirl: 65,
      sway: 45,
      spin: 70,
      windLines: true,
      glow: 20,
      opacity: 95,
      jitter: 70,
      colors: ["#ffffff", "#e7f5ff", "#d0ebff"],
    },
  },
  {
    id: "rain",
    label: "Rain",
    shapeIcon: "rain",
    patch: {
      flakeShapes: ["rain"],
      density: 260,
      size: 16,
      speed: 360,
      wind: 95,
      gusts: 45,
      swirl: 0,
      sway: 0,
      spin: 0,
      windLines: false,
      glow: 0,
      opacity: 82,
      jitter: 40,
      colors: ["#d0ebff", "#a5d8ff", "#74c0fc"],
    },
  },
  {
    id: "confetti",
    label: "Confetti",
    shapeIcon: "confetti",
    patch: {
      flakeShapes: ["confetti", "sparkle"],
      density: 110,
      size: 14,
      speed: 85,
      wind: 10,
      gusts: 25,
      swirl: 25,
      sway: 75,
      spin: 85,
      windLines: false,
      glow: 0,
      opacity: 100,
      jitter: 45,
      colors: ["#ff5c8a", "#ffd166", "#06d6a0", "#4cc9f0", "#b5179e"],
    },
  },
  {
    id: "petals",
    label: "Petals",
    shapeIcon: "petal",
    patch: {
      flakeShapes: ["petal"],
      density: 85,
      size: 15,
      speed: 48,
      wind: 65,
      gusts: 45,
      swirl: 45,
      sway: 80,
      spin: 60,
      windLines: false,
      glow: 0,
      opacity: 95,
      jitter: 50,
      colors: ["#fff0f5", "#ffc2d1", "#ff8fab", "#ffb3c6"],
    },
  },
  {
    id: "embers",
    label: "Embers",
    shapeIcon: "ember",
    patch: {
      flakeShapes: ["ember"],
      density: 95,
      size: 8,
      speed: -95,
      wind: 40,
      gusts: 55,
      swirl: 55,
      sway: 60,
      spin: 0,
      windLines: false,
      glow: 80,
      opacity: 95,
      jitter: 65,
      colors: ["#fff3b0", "#ff9f1c", "#ff595e", "#ffbf69"],
    },
  },
  {
    id: "dust",
    label: "Dust",
    shapeIcon: "dust",
    patch: {
      flakeShapes: ["dust"],
      density: 150,
      size: 6,
      speed: -12,
      wind: 18,
      gusts: 35,
      swirl: 75,
      sway: 65,
      spin: 0,
      windLines: false,
      glow: 40,
      opacity: 80,
      jitter: 75,
      colors: ["#fff5d6", "#ffe8b6", "#ffffff", "#e9d8b4"],
    },
  },
  {
    id: "leaves",
    label: "Leaves",
    shapeIcon: "leaf",
    patch: {
      flakeShapes: ["leaf"],
      density: 65,
      size: 18,
      speed: 55,
      wind: 90,
      gusts: 60,
      swirl: 55,
      sway: 85,
      spin: 70,
      windLines: false,
      glow: 0,
      opacity: 95,
      jitter: 50,
      colors: ["#e85d04", "#f48c06", "#faa307", "#d00000", "#c97a2c"],
    },
  },
  {
    id: "sandstorm",
    label: "Sandstorm",
    shapeIcon: "sandstorm",
    patch: {
      flakeShapes: ["sand", "dust"],
      density: 1500,
      size: 4,
      speed: -18,
      wind: 195,
      gusts: 80,
      swirl: 90,
      sway: 35,
      spin: 0,
      windLines: true,
      glow: 0,
      opacity: 82,
      jitter: 85,
      colors: ["#e8c99e", "#d6aa72", "#bf8b52", "#cfa36e"],
    },
  },
];

function buildArcPoints(anglesDeg: readonly number[], rx: number, ry: number): PathPoint[] {
  return anglesDeg.map((deg) => {
    const a = (deg * Math.PI) / 180;
    return [
      Math.round((0.5 + Math.cos(a) * rx) * 1000) / 1000,
      Math.round((0.5 + Math.sin(a) * ry) * 1000) / 1000,
    ];
  });
}

export interface TrackPresetResult {
  tracks: DecorTrack[];
  group?: DecorGroup;
}

function findAvailableLineY(existingTracks: readonly DecorTrack[]): number {
  const occupied = new Set<number>();
  for (const track of existingTracks) {
    const pts = track.points;
    if (track.kind !== "path" || !pts || pts.length !== 2) continue;
    const [a, b] = pts;
    if (!a || !b) continue;
    if (Math.abs(a[0]) < 0.01 && Math.abs(b[0] - 1) < 0.01 && Math.abs(a[1] - b[1]) < 0.01) {
      occupied.add(Math.round(a[1] * 100));
    }
  }
  for (let y = 0; y <= 88; y += 8) {
    if (!occupied.has(y)) return y / 100;
  }
  return 0;
}

export function createTrackPreset(
  preset: "line" | "frame" | "circle",
  size: StageSize = { w: 1920, h: 1080 },
  existingTracks: readonly DecorTrack[] = [],
): TrackPresetResult {
  if (preset === "frame") {
    const group: DecorGroup = { id: shortId("g"), name: "Frame" };
    const sides: readonly [string, PathPoint[]][] = [
      [
        "Left",
        [
          [0, 0],
          [0, 1],
        ],
      ],
      [
        "Bottom",
        [
          [0, 1],
          [1, 1],
        ],
      ],
      [
        "Right",
        [
          [1, 0],
          [1, 1],
        ],
      ],
      [
        "Top",
        [
          [0, 0],
          [1, 0],
        ],
      ],
    ];
    return {
      group,
      tracks: sides.map(([name, points]) => {
        const track = createTrack("path", name);
        track.points = points;
        track.groupId = group.id;
        return track;
      }),
    };
  }

  if (preset === "circle") {
    const group: DecorGroup = { id: shortId("g"), name: "Circle" };
    const bw = Math.max(1, size.w || 1920);
    const bh = Math.max(1, size.h || 1080);
    const rPx = Math.min(bw, bh) * 0.48;
    const rx = rPx / bw;
    const ry = rPx / bh;
    const specs: readonly [string, readonly number[]][] = [
      ["Bottom arc", [180, 135, 90, 45, 0]],
      ["Top arc", [180, -135, -90, -45, 0]],
    ];
    return {
      group,
      tracks: specs.map(([name, angles]) => {
        const track = createTrack("path", name);
        track.points = buildArcPoints(angles, rx, ry);
        track.smooth = true;
        track.closed = false;
        track.groupId = group.id;
        return track;
      }),
    };
  }

  const y = findAvailableLineY(existingTracks);
  const track = createTrack("path", "Line");
  track.points = [
    [0, y],
    [1, y],
  ];
  return { tracks: [track] };
}

export function createEffectPreset(kind: "lights" | "tinsel" | "cap" | "icicles"): DecorEffect {
  if (kind === "tinsel") return createEffect("tinsel");
  if (kind === "cap") return createEffect("cap");
  if (kind === "icicles") return createEffect("icicles");
  return createRandomGarland("path");
}

export function makeDefaultEditorApp(): EditorAppState {
  return createDefaultAppState();
}
