import assert from "node:assert/strict";
import { it } from "node:test";
import { blank, changePlacement, pathOf, place, screen } from "../scene/scene.js";
import type { Point2D } from "../widget/schema.js";
import { roundedPath } from "./contour.js";
import { canRound, remapCorners, setCorners } from "./corners.js";

const square: Point2D[] = [
  [0, 0],
  [100, 0],
  [100, 100],
  [0, 100],
];

it("only rounds interior vertices on open lines", () => {
  assert.equal(canRound(0, 4, false), false);
  assert.equal(canRound(1, 4, false), true);
  assert.equal(canRound(3, 4, false), false);
  assert.equal(canRound(3, 4, true), true);
});

it("respects sharp overrides and resets multiple corners to the contour value", () => {
  const local = setCorners(undefined, [0, 2], 0);
  const path = roundedPath(square, true, 100, 1, local);
  assert.deepEqual(path[0], [0, 0]);
  assert(path.some(([x, y]) => x === 100 && y === 100));
  assert(!path.some(([x, y]) => x === 100 && y === 0));
  assert.equal(setCorners(local, [0, 2]), undefined);
});

it("inserts the neighboring average and keeps the other overrides attached", () => {
  const longer: Point2D[] = [[0, 0], [50, 0], ...square.slice(1)];
  const options = { rounding: 20, closed: true };
  const local = { 0: 80, 2: 0 };
  const inserted = remapCorners(local, square, longer, options);
  assert.deepEqual(inserted, { 0: 80, 1: 50, 3: 0 });
  assert.deepEqual(remapCorners(inserted, longer, square, options), local);
});

it("keeps the first corner on split and rejoin", () => {
  const open: Point2D[] = [...square, [0, 0]];
  const local = { 0: 35, 1: 0, 3: 80 };
  assert.deepEqual(remapCorners(local, square, open, { seam: true }), local);
  assert.deepEqual(remapCorners(local, open, square, { seam: true }), local);
});

it("shares only geometry with decorations on the same contour", () => {
  const first = {
    ...place("lights", blank, screen, "a"),
    contour: "one",
    points: square,
    closed: true,
  };
  const others = [
    { ...first, id: "b" },
    { ...first, id: "c", contour: "two" },
  ];
  const [a, b, c] = changePlacement([first, ...others], first, { corners: { 1: 90 } });
  assert.ok(a && b && c);
  assert.deepEqual(pathOf(a), pathOf(b));
  assert.notDeepEqual(pathOf(a), pathOf(c));
});
