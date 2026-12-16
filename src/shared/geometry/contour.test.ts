import assert from "node:assert/strict";
import { it } from "node:test";
import { blank, changePlacement, H, place, screen, W } from "../scene/scene.js";
import { aspectOf, preset, rotateContour } from "../widget/contour.js";
import type { Point2D } from "../widget/schema.js";
import { measurePath, roundedPath } from "./contour.js";
import { circleBox } from "./decoration-shape.js";

const size = { width: 1024, height: 768 };
const rect = preset("rectangle", size).points ?? [];
const line: Point2D[] = [
  [0, 0],
  [100, 0],
];
const base = place("lights", blank, screen, "lights");

it("draws a physical circle from four rounded corners on a non-square canvas", () => {
  const [x, y, w, h] = circleBox(size);
  const vertices: Point2D[] = [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
  const path = roundedPath(vertices, true, 100, aspectOf(size));

  for (const [px, py] of path) {
    const radius = Math.hypot((px / W - 0.5) * size.width, (py / H - 0.5) * size.height);
    assert.ok(Math.abs(radius - size.height / 2) < 1e-5);
  }
});

it("joins curves to both ends of a rounded corner without doubling back", () => {
  const path = roundedPath(
    [
      [0, 0],
      [100, 0],
      [100, 100],
    ],
    false,
    100,
    1,
    undefined,
    { 0: { outgoing: [25, 0] }, 2: { incoming: [0, -25] } },
  );

  for (const [i, [x, y]] of path.entries()) {
    const prev = path[i - 1];
    if (prev) assert.ok(x >= prev[0] - 1e-8 && y >= prev[1] - 1e-8);
  }
});

it("preserves the rounded outline at a split seam", () => {
  const open = roundedPath([...rect, ...rect.slice(0, 1)], false, 60, 1);
  const closed = roundedPath(rect, true, 60, 1);
  assert.deepEqual(open, [...closed, ...closed.slice(0, 1)]);
});

it("scales and rotates around the contour center", () => {
  const result = rotateContour(
    [
      [440, 360],
      [840, 360],
    ],
    { width: W, height: H },
    90,
    0.5,
  );
  assert.deepEqual(result, [
    [640, 260],
    [640, 460],
  ]);
});

it("moves linked decorations without changing their individual look or visibility", () => {
  const a = { ...base, points: line, contour: "a" };
  const b = { ...a, id: "b", style: "b" };
  const independent = { ...b, id: "c", contour: "c" };
  const [, linked, other] = changePlacement([a, b, independent], a, {
    points: rect,
    closed: true,
    rounding: 25,
    hidden: true,
  });

  assert.deepEqual(linked, { ...b, points: rect, closed: true, rounding: 25 });
  assert.deepEqual(other, independent);
});

it("measures range boundaries by arc length across a corner", () => {
  const path = measurePath(
    [
      [0, 0],
      [100, 0],
      [100, 200],
    ],
    false,
    2,
  );
  assert.deepEqual(path.at(0.75), [100, 100]);
  assert.equal(path.nearest([102, 100]), 0.75);
});
