import assert from "node:assert/strict";
import test from "node:test";
import { defaultLighting } from "../widget/lighting.js";
import type { DecorEffect, Point2D } from "../widget/schema.js";
import { strips } from "./lighting-strips.js";

const box: Point2D[] = [
  [0, 0],
  [100, 0],
  [100, 100],
  [0, 100],
];
const light = defaultLighting();
const effect: DecorEffect = {
  type: "lighting",
  id: "test",
  lighting: light,
  zoneRuns: { 0: [[0, 1, 0]], 1: [[0, 1, 1]], 2: [[0, 1, 2]], 3: [[0, 1, 3]] },
};

test("equal segment settings preserve a single closed source", () => {
  const parts = strips(
    { ...effect, segmentOverrides: { 1: { lighting: { distance: light.distance } } } },
    light,
    box,
    true,
  );
  assert.deepEqual(parts, [{ points: box, light, left: true, closed: true }]);
});

test("a hidden side leaves a continuous open source across the contour origin", () => {
  const parts = strips(
    { ...effect, segmentOverrides: { 1: { visible: false } } },
    light,
    box,
    true,
  );
  assert.deepEqual(parts, [
    { points: [box[2], box[3], box[0], box[1]], light, left: true, closed: false },
  ]);
});

test("a local color inherits reach and keeps the other segments joined", () => {
  const parts = strips(
    { ...effect, segmentOverrides: { 1: { lighting: { color: "#abcdef" } } } },
    light,
    box,
    true,
  );
  assert.equal(parts.length, 2);
  assert.deepEqual(parts[1]?.light, { ...light, color: "#abcdef" });
  assert.equal(parts[0]?.points.length, 4);
});

test("outside follows the closed contour winding even for a single selected side", () => {
  assert.ok(strips(effect, light, box, true)[0]?.left);
  assert.ok(!strips(effect, light, [...box].reverse(), true)[0]?.left);
  assert.ok(strips(effect, { ...light, side: "inside" }, [...box].reverse(), true)[0]?.left);
});

test("a full turn switches sides without reversing travel along the polyline", () => {
  const path = box.slice(0, 3);
  for (const sign of [-1, 1]) {
    const at = (degrees: number) =>
      strips(effect, { ...light, tilt: degrees * sign }, path, false)[0];
    assert.equal(at(89)?.left, true);
    assert.equal(at(90)?.light.tilt, 90 * sign);
    assert.equal(at(91)?.left, false);
    assert.equal(at(91)?.light.tilt, 89 * sign);
    assert.equal(at(180)?.left, false);
    assert.ok(at(180)?.light.tilt === 0);
  }
});

test("inactive motion and point controls cannot split a uniform closed strip", () => {
  const patch = { savedMotion: "pulse" as const, speed: 10, depth: 20, angle: 90, beamAngle: 120 };
  const parts = strips(
    { ...effect, segmentOverrides: { 1: { lighting: patch } } },
    light,
    box,
    true,
  );
  assert.equal(parts.length, 1);
  assert.equal(parts[0]?.closed, true);
});

test("a stored motion preference does not break the seam between visible sides", () => {
  const parts = strips(
    {
      ...effect,
      segmentOverrides: { 1: { visible: false }, 3: { lighting: { savedMotion: "flicker" } } },
    },
    light,
    box,
    true,
  );
  assert.equal(parts.length, 1);
  assert.deepEqual(parts[0]?.points, [box[2], box[3], box[0], box[1]]);
});

test("an explicit closing vertex does not create an extra lighting segment", () => {
  const local = { ...effect, segmentOverrides: { 3: { visible: false } } };
  assert.deepEqual(strips(local, light, [...box, [0, 0]], true), strips(local, light, box, true));
});

test("active animation speed still distinguishes neighboring segments", () => {
  const parts = strips(
    { ...effect, segmentOverrides: { 0: { lighting: { speed: 75 } } } },
    { ...light, motion: "pulse" },
    box,
    true,
  );
  assert.equal(parts.length, 2);
});
