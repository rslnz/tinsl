import assert from "node:assert/strict";
import { it } from "node:test";
import { divide, ellipse, remapCurves } from "../geometry/bezier.js";
import { roundedPath } from "../geometry/contour.js";
import { resizeShape } from "../geometry/transform-path.js";
import { styleFor } from "../scene/scene.js";
import type { Point2D } from "../widget/schema.js";
import { intervals, moveDivider, removeDivider, removeZone, splitZone } from "./dividers.js";
import { layoutZones, ruler, styledRuns, zoneRuns } from "./zones.js";

const size = { width: 1280, height: 720 };
const rect: Point2D[] = [
  [0, 0],
  [100, 0],
  [100, 100],
  [0, 100],
];

it("measures the contour in physical pixels", () => {
  assert.equal(ruler(rect, true, { width: 2560, height: 720 }).total, 600);
});

it("clips a zone without changing the saved distances", () => {
  const items = [
    { start: 80, length: 40 },
    { start: 140, length: 10 },
  ];
  assert.deepEqual(layoutZones(items, 100, false).rows, [
    { visible: [[80, 100]], overflow: true },
    { visible: [], overflow: true },
  ]);
  assert.deepEqual(layoutZones(items, 150, false).free, [
    [0, 80],
    [120, 140],
  ]);
});

it("wraps the seam without painting a shared interval twice", () => {
  const { rows } = layoutZones(
    [
      { start: 5, length: 20 },
      { start: 80, length: 30 },
    ],
    100,
    true,
  );
  assert.deepEqual(rows[1], {
    visible: [
      [80, 100],
      [0, 5],
    ],
    overflow: true,
  });
});

it("splits the selected zone with its local settings and keeps the preceding style on merge", () => {
  const first = splitZone(styleFor("lights"), false);
  first.effect.segmentOverrides = { 0: { glow: 25 }, 1: { size: 50 } };
  const split = splitZone(first, false, 0);
  assert.deepEqual(split.dividers?.cuts, [0.25, 0.5]);
  assert.deepEqual(split.effect.segmentOverrides, {
    0: { glow: 25 },
    1: { glow: 25 },
    2: { size: 50 },
  });
  const merged = removeDivider(split, 1);
  assert.deepEqual(merged.effect.segmentOverrides, { 0: { glow: 25 }, 1: { glow: 25 } });
  const whole = removeDivider(merged, 0);
  assert.equal(whole.dividers, undefined);
  assert.equal(whole.effect.glow, 25);
});

it("splits closed paths into two zones and handles the seam", () => {
  const initial = splitZone(styleFor("lights"), true);
  assert.ok(initial.dividers);
  initial.effect.segmentOverrides = { 0: { glow: 10 }, 1: { glow: 30 } };
  const moved = moveDivider(initial.dividers, 0, -0.25);
  assert.deepEqual(intervals(moved), [
    { start: 0.75, length: 0.75 },
    { start: 0.5, length: 0.25 },
  ]);
  assert.equal(removeDivider(initial, 0).effect.glow, 30);
});

it("limits divider motion to adjacent zones", () => {
  const moved = moveDivider({ cuts: [0.3, 0.6], closed: false }, 0, 0.8);
  assert.ok((moved.cuts[0] ?? 1) < 0.6);
  assert.equal(moved.cuts[1], 0.6);
});

it("styles a subrange without adding anchors to the wire", () => {
  const points: Point2D[] = [
    [0, 0],
    [100, 0],
  ];
  const runs = zoneRuns(ruler(points, false, size), [{ start: 25, length: 50 }]);
  const parts = styledRuns([points], runs, { 0: { size: 32 } });
  assert.deepEqual(
    parts.map((p) => p.override?.size),
    [undefined, 32, undefined],
  );
  assert.deepEqual(parts[1]?.curve, [
    [25, 0],
    [75, 0],
  ]);
  assert.equal(points.length, 2);
});

it("keeps the opposite corner fixed during a proportional resize", () => {
  const shape = resizeShape(rect, undefined, [0, 0], 20, 10, false, true);
  assert.deepEqual(shape.points, [
    [15, 15],
    [100, 15],
    [100, 100],
    [15, 100],
  ]);
});

it("inserts an ellipse node on the same cubic", () => {
  const { points, curves } = ellipse([0, 0, 100, 200]);
  const part = divide(points, curves, 0);
  assert.ok(part);
  const next = [...points.slice(0, 1), part.mid, ...points.slice(1)];
  const halves = remapCurves(curves, points, next, true, false);
  const old = roundedPath(points, true, 0, 1, undefined, curves);
  const path = roundedPath(next, true, 0, 1, undefined, halves);
  old.forEach(([x, y], i) => {
    const point = path[i < 32 ? i * 2 : i + 32];
    assert.ok(point && Math.hypot(point[0] - x, point[1] - y) < 1e-7);
  });
});

it("keeps a narrow existing zone stable while clamping a drag against the next divider", () => {
  const initial = { closed: false, cuts: [0.49, 0.5] };
  assert.deepEqual(moveDivider(initial, 0, 0.6, 0.04).cuts, initial.cuts);
  assert.deepEqual(moveDivider(initial, 0, 0.4, 0.04).cuts, [0.4, 0.5]);
});

it("deleting the first open segment keeps the next segment's style, visibility and pins", () => {
  const style = splitZone(styleFor("lights"), false);
  style.effect.segmentOverrides = { 0: { size: 18, visible: false }, 1: { size: 55 } };

  const whole = removeZone(style, 0);
  assert.equal(whole.effect.size, 55);
  assert.equal(whole.effect.visible, true);
  assert.equal(removeZone(style, 1).effect.visible, false);

  const longer = { ...style, dividers: { closed: false, cuts: [0.2, 0.6], pins: [1, 2] } };
  const result = removeZone(longer, 0);
  assert.deepEqual(result.dividers, { closed: false, cuts: [0.6], pins: [2] });
  assert.deepEqual(result.effect.segmentOverrides, { 0: { size: 55 } });
});
