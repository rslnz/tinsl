import assert from "node:assert/strict";
import { it } from "node:test";
import { blank, place, screen, styleFor } from "../scene/scene.js";
import { initialLayout, isLayoutContained, onLine, resizeLayout } from "./layout.js";
import { standaloneFrame } from "./standalone-frame.js";

const frame = initialLayout({ width: 800, height: 500 });
const item = place("lights", blank, screen, "a");

it("uses a vertical edge for a one-pixel canvas without changing the underlying path", () => {
  const line = resizeLayout(frame, { width: 1, height: 400 });
  const path = {
    ...item,
    points: [
      [30, 40],
      [100, 115],
    ] as [number, number][],
  };
  assert.equal(onLine(path, line.size).edge, "Left");
  assert.equal(onLine(path, frame.size), path);
});

it("keeps the requested dimensions when cropped", () => {
  const result = standaloneFrame(frame.size, [item], { a: styleFor("lights") }, true);
  assert.deepEqual(result, { ...frame.size, pads: [0, 0, 0, 0] });
});

it("enforces containment only for fixed frame layouts", () => {
  const contained = { ...frame, contain: true, crop: true };
  assert.equal(isLayoutContained(contained), true);
  assert.equal(isLayoutContained({ ...contained, auto: true }), false);
  assert.equal(isLayoutContained(resizeLayout(contained, { width: 800, height: 1 })), false);
});
