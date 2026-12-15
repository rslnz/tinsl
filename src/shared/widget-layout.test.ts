import assert from "node:assert/strict";
import { it } from "node:test";
import { blank, place, screen, styleFor } from "./scene.js";
import { standaloneFrame } from "./standalone-frame.js";
import { changeShape, initialLayout, resizeLayout, shapeItem } from "./widget-layout.js";

const frame = initialLayout({ width: 800, height: 500 });
const item = place("lights", blank, screen, "a");

it("uses the smaller side for the diameter and restores frame dimensions", () => {
  const circle = changeShape(frame, "circle");
  assert.deepEqual(circle.size, { width: 500, height: 500 });
  assert.equal(shapeItem(item, circle).target.shape, "round");
  assert.deepEqual(changeShape(circle, "frame").size, frame.size);
});

it("keeps a freeform path when switching shapes without changing the underlying decoration", () => {
  const path = {
    ...changeShape(frame, "freeform"),
    points: [
      [30, 40],
      [100, 115],
    ] as [number, number][],
  };
  const line = resizeLayout(path, { width: 1, height: 400 });
  assert.equal(shapeItem(item, line).edge, "Left");
  assert.deepEqual(shapeItem(item, changeShape(line, "freeform")).points, path.points);
  assert.equal(item.points, undefined);
});

it("keeps the requested dimensions when cropped", () => {
  const result = standaloneFrame(frame.size, [item], { a: styleFor("lights") }, true);
  assert.deepEqual(result, { ...frame.size, pads: [0, 0, 0, 0] });
});
