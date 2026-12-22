import { ATMO_PRESETS } from "../shared/widget/atmosphere-presets.js";
import {
  type CanvasLayer,
  createAtmosphereLayer,
  createEffect,
  type DecorTrack,
  type EffectParams,
  type Point2D,
  type WidgetConfig,
} from "../shared/widget/schema.js";

function track(
  id: string,
  points: Point2D[],
  kind: "cap" | "icicles" | "garland" | "tinsel",
  options: EffectParams,
): DecorTrack {
  return { id, kind: "path", points, effects: [{ ...createEffect(kind), id, ...options }] };
}

function particles(id: string, density: number, opacity: number, size: number): CanvasLayer {
  const preset = ATMO_PRESETS.find((p) => p.id === id);
  return { ...createAtmosphereLayer(id), ...preset?.patch, density, opacity, size, seed: 41 };
}

type Anchor = [x: number, y: number, sag?: number];

function wire(anchors: Anchor[], scaleY: number): Point2D[] {
  const points: Point2D[] = [];
  let previous = anchors[0];
  for (const [x, y, sag = 0] of anchors.slice(1)) {
    if (!previous) break;
    const [a, b] = previous;
    for (let j = 0; j <= 55; j++) {
      const t = j / 55;
      points.push([a + (x - a) * t, (b * (1 - t) + y * t + 4 * sag * t * (1 - t)) * scaleY]);
    }

    previous = [x, y];
  }

  return points;
}

function strands(width: number, height: number, scale: number, stars: boolean): CanvasLayer[] {
  const front: Anchor[] =
    width < 650
      ? [
          [-0.08, -14],
          [0.5, 12, 68],
          [1.08, -18, 68],
        ]
      : [
          [-0.08, -18],
          [0.26, 15, 102],
          [0.74, 15, 66],
          [1.08, -18, 102],
        ];
  const back: Anchor[] = [
    [-0.1, -20],
    [0.44, -15, 73],
    [1.1, -20, 84],
  ];
  const fairy = wire(back, scale / height);
  const lights: EffectParams = {
    glow: 92,
    depth: 30,
    cycles: 12,
    blinkMode: "random",
    blinkDuty: 20,
    wireColor: "#575052",
    wireStyle: "single",
    jitter: 12,
  };
  const layers: CanvasLayer[] = [];
  if (!stars)
    layers.push(
      track("spruce", fairy, "tinsel", {
        colors: ["#1b463e", "#46765a", "#243c31"],
        size: 12 * scale,
        fullness: 98,
        sparkle: 17,
      }),
    );

  layers.push(
    track("fairy", fairy, "garland", {
      ...lights,
      colors: stars ? ["#f6b451", "#fff3bc"] : ["#ffc174", "#ffe1ad"],
      bulbShapes: ["round"],
      size: (stars ? 9 : 8) * scale,
      itemCount: Math.round((width * 1.2) / (32 * scale)),
    }),
  );
  layers.push(
    track(stars ? "stars" : "main", wire(front, scale / height), "garland", {
      ...lights,
      colors: stars
        ? ["#ffbe46", "#fff1a7"]
        : ["#ff5444", "#ffbf50", "#40dbac", "#83baff", "#ff7d90", "#ffd983"],
      bulbShapes: [stars ? "star" : "classic"],
      size: 23 * scale,
      itemCount: Math.round((width * 1.16) / ((stars ? 61 : 53) * scale)),
    }),
  );
  return layers;
}

export function preview(theme: string, width: number, height: number): WidgetConfig {
  const scale = Math.min(1, height / 830, width / 760 + 0.22);
  const layers: CanvasLayer[] = [];
  switch (theme) {
    case "Christmas":
      layers.push(particles("snow", 88, 55, 6), ...strands(width, height, scale, false));
      break;
    case "Winter":
      layers.push(
        particles("snow", 196, 78, 10),
        track(
          "ice",
          [
            [0, 0],
            [1, 0],
          ],
          "icicles",
          { size: 105 * scale, itemCount: Math.round(width / (21 * scale)) },
        ),
      );
      break;
    case "Celebration":
      layers.push(particles("confetti", 145, 89, 15), ...strands(width, height, scale, true));
      break;
    case "Rain":
      layers.push(particles("rain", 330, 48, 16));
  }

  return { id: theme, type: "canvas", layers };
}

// Trace the logo in its SVG viewBox. Extra resolution keeps short snow caps distinct.
const detail = 4;
function cap(letter: string, size: number, overhang: number, points: Point2D[]): DecorTrack {
  return track(
    `snow-${letter}`,
    points.map(([x, y]) => [x / 286, y / 95]),
    "cap",
    { size: size * detail, overhang, jitter: 90, colors: ["#e3f2ff"] },
  );
}

export const logoSnow: WidgetConfig = {
  id: "logo",
  type: "canvas",
  referenceSize: { w: 286 * detail, h: 95 * detail },
  layers: [
    cap("t", 11, 58, [
      [73, 14],
      [76, 11],
      [85, 10],
      [92, 11],
      [95, 12],
    ]),
    cap("bar", 4, 42, [
      [94, 31],
      [102, 29],
      [109, 31],
    ]),
    cap("dot", 7, 54, [
      [119, 6],
      [124, 2],
      [129, 1],
      [134, 3],
    ]),
    cap("n", 9, 42, [
      [147, 34],
      [149, 30],
      [161, 30],
      [168, 36],
      [177, 30],
      [187, 28],
      [196, 30],
      [203, 35],
    ]),
    cap("s", 9, 54, [
      [218, 36],
      [224, 32],
      [234, 29],
      [245, 30],
      [251, 33],
    ]),
    cap("l", 11, 96, [
      [270, 5],
      [281, 4],
      [286, 6],
      [288, 10],
    ]),
  ],
};
