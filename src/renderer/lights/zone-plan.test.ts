import assert from "node:assert/strict";
import { it } from "node:test";
import { styleFor } from "../../shared/scene/scene.js";
import type { DecorEffect, Point2D } from "../../shared/widget/schema.js";
import { zonePlan } from "./zone-plan.js";

const line: Point2D[][] = [
  [
    [0, 0],
    [600, 0],
  ],
];
const effect: DecorEffect = { ...styleFor("lights").effect, spacing: 40, sag: 20, spansCount: 1 };
const divided: DecorEffect = {
  ...effect,
  zoneRuns: {
    0: [
      [0, 0.5, 0],
      [0.5, 1, 1],
    ],
  },
};

it("keeps the original sag, bulb positions and phase when only colors differ", () => {
  const before = zonePlan(line, effect, 17, false);
  const after = zonePlan(
    line,
    { ...divided, segmentOverrides: { 1: { colors: ["#fff"] } } },
    17,
    false,
  );
  assert.deepEqual(before.curve, after.curve);
  assert.equal(after.wires.length, 1);
  assert.equal(before.slots.length, after.slots.length);
  after.slots.forEach(({ x, y, phase }, i) => {
    const prev = before.slots[i];
    assert.ok(
      prev && Math.abs(x - prev.x) + Math.abs(y - prev.y) + Math.abs(phase - prev.phase) < 1e-6,
    );
  });
});

it("joins a sagging zone to a straight hidden section without redistributing slots", () => {
  const both = zonePlan(line, { ...divided, segmentOverrides: { 1: { sag: 0 } } }, 17, false);
  const hidden = zonePlan(
    line,
    { ...divided, segmentOverrides: { 1: { sag: 0, visible: false } } },
    17,
    false,
  );
  assert.deepEqual(both.slots, hidden.slots);
  assert.equal(hidden.wires.length, 1);
  const end = hidden.wires[0]?.curve.at(-1);
  assert.ok(end && Math.abs(end[0] - 300) + Math.abs(end[1]) < 1e-6);
});

it("centers each spacing run and synchronizes mirrored waves", () => {
  const plan = zonePlan(
    line,
    { ...divided, sag: 0, waveOrigin: "zone", segmentOverrides: { 1: { blinkDir: "left" } } },
    17,
    false,
  );
  assert.ok(Math.abs((plan.slots[0]?.phase ?? 0) + (plan.slots.at(-1)?.phase ?? 0)) < 1e-6);
  const different = zonePlan(
    line,
    { ...divided, sag: 0, segmentOverrides: { 1: { spacing: 60 } } },
    17,
    false,
  );
  assert.equal(different.slots.length, 13);
  assert.equal(different.slots[8]?.distance, 330);
});

it("advances a whole number of wave periods around a closed path", () => {
  const square: Point2D[][] = [
    [
      [0, 0],
      [250, 0],
    ],
    [
      [250, 0],
      [250, 250],
    ],
    [
      [250, 250],
      [0, 250],
    ],
    [
      [0, 250],
      [0, 0],
    ],
  ];
  const { slots } = zonePlan(square, { ...effect, sag: 0 }, 17, true);
  const sample = slots[1];
  assert.ok(sample && Math.abs((sample.phase * 1000) / sample.distance - 6 * Math.PI) < 1e-6);
});
