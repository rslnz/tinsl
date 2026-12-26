import assert from "node:assert/strict";
import { test } from "node:test";
import { createFeatherMeasure, featherWidth } from "../shared/geometry/feather.js";
import type { Point2D } from "../shared/widget/schema.js";
import { edtDistances, featherDistances } from "./feather-distance.js";

test("the inward feather uses Euclidean distance at a concave vertex", () => {
  const points: Point2D[] = [
    [0, 0],
    [8, 0],
    [8, 8],
    [5, 8],
    [5, 4],
    [3, 4],
    [3, 8],
    [0, 8],
  ];
  const grid = { width: 8, height: 8, left: 0, top: 0, scaleX: 1, scaleY: 1 };
  const distances = featherDistances(points, grid, 2);
  assert.equal(distances[3 * 8 + 2], 0.5);
  assert.equal(distances[4 * 8 + 2], 0.25);
  assert.equal(distances[2 * 8 + 1], 2.25);
});

test("the feather measures distance in scene pixels on a cropped, nonuniform grid", () => {
  const points: Point2D[] = [
    [0, 0],
    [8, 8],
    [0, 8],
  ];
  const grid = { width: 4, height: 4, left: 2, top: 1, scaleX: 2, scaleY: 1 };
  const distances = featherDistances(points, grid, 1);
  assert.equal(distances[0], 0.03125);
  assert.equal(distances[2], 0.28125);
  assert.equal(distances[12], 1);
});

test("softness scales with the short side of the cutout", () => {
  const rectangle = (h: number): Point2D[] => [
    [0, 0],
    [400, 0],
    [400, h],
    [0, h],
  ];
  assert.equal(featherWidth(rectangle(100), 50), 25);
  assert.equal(featherWidth(rectangle(200), 50), 50);
  assert.equal(featherWidth(rectangle(200), 100), 100);
});

test("full softness reaches the off-center incenter of a scalene triangle", () => {
  const width = featherWidth(
    [
      [0, 0],
      [600, 0],
      [0, 800],
    ],
    100,
  );
  assert.ok(width >= 200 && width <= 201);
});

test("a translated contour keeps feather width while reshaping updates it", () => {
  const measure = createFeatherMeasure();
  const square: Point2D[] = [
    [0, 0],
    [100, 0],
    [100, 100],
    [0, 100],
  ];
  assert.equal(measure(square, 20), 10);
  assert.equal(
    measure(
      square.map(([x, y]) => [x + 46, y - 25]),
      60,
    ),
    30,
  );
  assert.equal(
    measure(
      square.map(([x, y]) => [x, y / 2]),
      60,
    ),
    15,
  );
});

test("edtDistances computes exact squared Euclidean distance and respects clipped edges", () => {
  const data = new Uint8ClampedArray(5 * 5 * 4);
  for (let i = 0; i < 25; i++) data[i * 4 + 3] = 255;
  const distances = edtDistances(data, 5, 5, 1, 1, 10);
  // Corner (0,0) is 1px from boundary; center (2,2) is 3px from boundary.
  assert.equal(distances[0], 1);
  assert.equal(distances[1 * 5 + 1], 4);
  assert.equal(distances[2 * 5 + 2], 9);

  // When top/left edges are clipped, corner (0,0) should not treat top/left as exterior.
  const clipped = edtDistances(data, 5, 5, 1, 1, 10, {
    top: true,
    right: false,
    bottom: false,
    left: true,
  });
  assert.equal(clipped[0], 25);
});
