import assert from "node:assert/strict";
import { it } from "node:test";
import { blank, place, screen, styleFor } from "../scene/scene.js";
import { clipsLayout, initialLayout, onLine, resizeLayout } from "./layout.js";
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

it("clips new frames to their requested dimensions by default", () => {
  const result = standaloneFrame(frame.size, [item], { a: styleFor("lights") }, clipsLayout(frame));
  assert.deepEqual(result, { ...frame.size, pads: [0, 0, 0, 0] });
});

it("leaves new one-pixel lines unclipped", () => {
  assert.equal(clipsLayout(initialLayout({ width: 800, height: 1 })), false);
});

it("suspends Clip in line mode and restores the frame preference", () => {
  for (const crop of [true, false]) {
    const line = resizeLayout({ ...frame, crop }, { width: 800, height: 1 });
    assert.equal(clipsLayout(line), false);
    assert.equal(clipsLayout(resizeLayout(line, frame.size)), crop);
  }
});
