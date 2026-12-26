import assert from "node:assert/strict";
import { it } from "node:test";
import { parallelLine, parallelPath } from "../geometry/parallel-line.js";
import { styleFor } from "../scene/scene.js";
import type { Point2D } from "../widget/schema.js";
import { isWidgetConfig } from "../widget/validation.js";
import { contourRuns, distanceToEnd, joinedRuns, tinselPath } from "./contour-runs.js";
import { removeDivider } from "./dividers.js";
import { ruler, zoneRuns } from "./zones.js";

const points: Point2D[] = [
  [0, 0],
  [60, 0],
  [60, 40],
];
const measure = ruler(points, false, { width: 1280, height: 720 });
const spans = zoneRuns(measure, [
  { start: 0, length: 30 },
  { start: 30, length: 50 },
  { start: 80, length: 20 },
]);

it("leaves a gap in the path timeline when hiding a segment across a corner", () => {
  const { effect } = styleFor("neon");
  effect.zoneRuns = spans;
  effect.segmentOverrides = { 1: { visible: false } };
  const runs = contourRuns(points, effect);
  assert.deepEqual(
    runs.map((run) => [run.start, run.end]),
    [
      [0, 0.3],
      [0.8, 1],
    ],
  );
  assert.deepEqual(runs[1]?.points, [
    [60, 20],
    [60, 40],
  ]);
});

it("joins equal styles across a divider without starting a new run at each vertex", () => {
  const { effect } = styleFor("tinsel");
  effect.zoneRuns = spans;
  effect.segmentOverrides = { 0: { size: 44 }, 1: { size: 44 } };
  const runs = contourRuns(points, effect);
  assert.equal(runs.length, 2);
  assert.deepEqual(runs[0]?.points.at(-1), [60, 20]);
  assert.equal(runs[0]?.patch?.size, 44);
});

it("keeps global neon motion and line geometry when the final divider is removed", () => {
  const style = styleFor("neon");
  style.dividers = { closed: false, cuts: [0.5] };
  const neon = style.effect.neon;
  assert.ok(neon);
  neon.motion = "segment";
  neon.strips = 3;
  style.effect.segmentOverrides = { 0: { neon: { width: 22 } } };
  const merged = removeDivider(style, 0);
  assert.deepEqual(merged.effect.neon, { ...neon, width: 22 });
  assert.equal(merged.effect.segmentOverrides, undefined);
});

it("validates neon overrides and excludes per-section motion", () => {
  const { effect } = styleFor("neon");
  const config = (neon: unknown) => ({
    type: "canvas",
    id: "demo",
    layers: [
      {
        id: "track",
        points,
        effects: [{ ...effect, zoneRuns: spans, segmentOverrides: { 0: { neon } } }],
      },
    ],
  });
  assert.ok(isWidgetConfig(config({ width: 25, brightness: 0 })));
  assert.ok(!isWidgetConfig(config({ width: -1 })));
  assert.ok(!isWidgetConfig(config({ motion: "flow" })));
});

it("tapers snow only at exposed ends, including gaps left by hidden sections", () => {
  const { effect } = styleFor("cap");
  effect.zoneRuns = spans;
  effect.segmentOverrides = { 0: { size: 30 }, 2: { visible: false } };
  const runs = joinedRuns(points, effect);
  assert.equal(runs[0]?.joinEnd, true);
  assert.equal(runs[1]?.joinStart, true);
  assert.equal(runs[1]?.joinEnd, false);
  assert.equal(distanceToEnd(0, 50, true, false), 50);
  assert.equal(distanceToEnd(50, 50, true, false), 0);
});

it("keeps the same sag across a tinsel divider and measures the bend for padding", () => {
  const { effect } = styleFor("tinsel");
  const path: Point2D[] = [
    [0, 0],
    [200, 0],
  ];
  effect.sag = 30;
  effect.spansCount = 1;
  const before = tinselPath(path, effect);
  effect.zoneRuns = {
    0: [
      [0, 0.5, 0],
      [0.5, 1, 1],
    ],
  };
  effect.segmentOverrides = { 1: { size: 50 } };
  const after = tinselPath(path, effect);
  assert.deepEqual(after.curve, before.curve);
  const edge = after.runs?.[0]?.points.at(-1);
  assert.ok(edge && edge[1] > 0);
  assert.deepEqual(edge, after.runs?.[1]?.points[0]);
});

it("maps a parallel neon strip back to the original edges after a collapsed vertex", () => {
  const { effect } = styleFor("neon");
  effect.zoneRuns = { 0: [[0, 1, 0]], 2: [[0, 1, 1]], 3: [[0, 1, 2]] };
  effect.segmentOverrides = { 1: { visible: false }, 2: { neon: { width: 26 } } };
  const { curve, loop, sourceEdges } = parallelPath(
    [
      [0, 0],
      [50, 0],
      [50, 0],
      [50, 50],
      [0, 50],
    ],
    false,
  );
  const runs = contourRuns(parallelLine(curve, 4, loop), effect, sourceEdges);
  assert.deepEqual(
    runs.map((r) => r.points),
    [
      [
        [0, 4],
        [46, 4],
      ],
      [
        [46, 46],
        [0, 46],
      ],
    ],
  );
  assert.equal(runs[1]?.patch?.neon?.width, 26);
});

it("joins both ends of a closed snow surface with the same style across all sections", () => {
  const { effect } = styleFor("cap");
  const path: Point2D[] = [
    [50, 0],
    [100, 0],
    [100, 50],
    [0, 50],
    [0, 0],
    [50, 0],
  ];
  effect.segmentOverrides = Object.fromEntries(path.slice(1).map((_, i) => [i, { size: 30 }]));
  const runs = joinedRuns(path, effect);
  assert.equal(runs.length, 1);
  assert.ok(runs[0]?.joinStart && runs[0].joinEnd);
});

it("preserves smooth tinsel sag and keeps the original wire when hiding an edge", () => {
  const { effect } = styleFor("tinsel");
  effect.sag = 45;
  effect.spansCount = 1;
  const path: Point2D[] = [
    [0, 0],
    [50, 0],
    [100, 0],
    [150, 0],
    [200, 0],
  ];
  const expected = tinselPath(path, effect, true).curve;
  assert.ok((expected[2]?.[1] ?? 0) > 0);
  effect.segmentOverrides = { 0: { visible: false } };
  const { curve, runs } = tinselPath(path, effect, true);
  assert.deepEqual(curve, expected);
  assert.deepEqual(runs?.[0]?.points, expected.slice(1));
});
