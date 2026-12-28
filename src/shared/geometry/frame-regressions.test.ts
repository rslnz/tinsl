import assert from "node:assert/strict";
import { it } from "node:test";
import { blank, H, place, screen, styleFor, W } from "../scene/scene.js";
import { standaloneFrame } from "../widget/standalone-frame.js";
import { strips } from "./lighting-strips.js";
import { orientedFrame, resizeTo } from "./oriented-frame.js";

const size = { width: W, height: H };
it("keeps the center and requested width of a rotated frame outside the canvas", () => {
  const item = place("lights", blank, screen, "id");
  item.points = [
    [20, 10],
    [80, 70],
    [70, 80],
    [10, 20],
  ];
  item.rotation = 45;
  item.closed = true;
  const resized = orientedFrame({ ...item, ...resizeTo(item, size, "Width", 3000) }, size);
  assert.equal(Math.round(resized.width), 3000);
  assert.deepEqual(resized.at([0.5, 0.5]).map(Math.round), [45, 45]);
});
it("crops to the only visible edge without custom zones", () => {
  const item = place("lights", blank, screen, "id");
  item.points = [
    [20, 10],
    [80, 10],
    [80, 70],
    [20, 70],
  ];
  item.closed = true;
  const style = styleFor("lights");
  style.effect.segmentOverrides = {
    1: { visible: false },
    2: { visible: false },
    3: { visible: false },
  };
  assert.deepEqual(
    standaloneFrame(size, [item], { id: style }, false, true).trim?.box,
    [20, 10, 60, 1],
  );
});
it("keeps a hidden loop out of a touching lighting contour", () => {
  const { effect } = styleFor("lighting");
  assert.ok(effect.lighting);
  effect.segmentOverrides = { 0: { visible: false }, 1: { visible: false } };
  const parts = strips(
    effect,
    effect.lighting,
    [
      [0, 0],
      [2, 1],
      [0, 0],
      [3, 0],
      [2, 4],
    ],
    true,
  );
  assert.equal(parts[0]?.closed, false);
  assert.equal(parts[0]?.points.length, 4);
});
