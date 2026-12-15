import assert from "node:assert/strict";
import { it } from "node:test";
import { divide, ellipse, remapCurves } from "./bezier.js";
import { roundedPath } from "./contour.js";
import { intervals, moveDivider, removeDivider, splitZone } from "./dividers.js";
import { blank, layer, place, screen, styleFor } from "./scene.js";
import { resizeShape } from "./transform-path.js";
import type { Point2D } from "./widget-schema.js";
import { upgradeZones } from "./zone-migration.js";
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

it("retains previous absolute areas and fills gaps during migration", () => {
  const item = { ...place("lights", blank, screen, "a"), points: rect.slice(0, 2), closed: false };
  const style = styleFor("lights");
  style.zones = { size, reference: 100, items: [{ start: 20, length: 30 }] };
  style.effect.segmentOverrides = { 0: { glow: 72 } };
  const next = upgradeZones({ items: [item], styles: { [item.style]: style } }, size).styles[
    item.style
  ];
  assert.deepEqual(next?.dividers?.cuts, [0.2, 0.5]);
  assert.deepEqual(next?.effect.segmentOverrides, { 1: { glow: 72 } });
});

it("styles a subrange without adding anchors to the wire", () => {
  const points: Point2D[] = [
    [0, 0],
    [100, 0],
  ];
  const runs = zoneRuns(points, false, {
    size,
    items: [{ start: 25, length: 50 }],
    reference: 100,
  });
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

it("preserves old side overrides as independent zones", () => {
  const item = { ...place("lights", blank, screen, "a"), points: rect, closed: true };
  const style = styleFor("lights");
  style.effect.segmentOverrides = { 2: { size: 15 } };
  const project = upgradeZones({ items: [item], styles: { [item.style]: style } }, size);
  const migrated = project.styles[item.style];
  assert.ok(migrated);
  assert.deepEqual(migrated.dividers?.cuts, [0.5, 0.75]);
  const track = layer(item, migrated);
  assert.ok(!("type" in track));
  assert.deepEqual(track.effects[0]?.zoneRuns?.[2], [[0, 1, 0]]);
  assert.equal(upgradeZones(project, size), project);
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
