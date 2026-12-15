import assert from "node:assert/strict";
import { it } from "node:test";
import type { Point2D } from "../shared/index.js";
import { bulbOrientationAngle, contourWinding } from "./light-orientation.js";

it("points outward on a frame regardless of its drawing direction", () => {
  const frame: Point2D[] = [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
    [0, 0],
  ];

  const clockwise = bulbOrientationAngle("outward", [1, 0], contourWinding(frame), 0, 0);
  const reversed = bulbOrientationAngle(
    "outward",
    [-1, 0],
    contourWinding([...frame].reverse()),
    0,
    0,
  );

  assert.ok(Math.abs(Math.sin(clockwise)) < 1e-9);
  assert.equal(Math.cos(clockwise), -1);
  assert.equal(Math.cos(reversed), -1);
});
