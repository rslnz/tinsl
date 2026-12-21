import assert from "node:assert/strict";
import { it } from "node:test";
import { blank, place, screen, styleFor } from "../scene/scene.js";
import { candidatesAt, nextPick } from "./picking.js";

it("selects the whole decoration before drilling into a section", () => {
  assert.deepEqual(nextPick(0, 2, false), { index: 0, side: undefined });
  assert.deepEqual(nextPick(0, 2, true, 0), { index: 0, side: 0 });
});

it("switches directly between sections of the active decoration", () => {
  assert.deepEqual(nextPick(1, 3, false, 2, 0), { index: 1, side: 2 });
});

it("cycles to the next layer after selecting the same section again", () => {
  assert.deepEqual(nextPick(0, 2, true, 0, 0), { index: 1, side: undefined });
});

it("wraps around the stack for layers without sections", () => {
  assert.deepEqual(nextPick(2, 3, true), { index: 0, side: undefined });
});

it("picks particles inside their contour and ignores the rest of the canvas", () => {
  const item = place("snow", blank, screen, "particles");
  item.points = [
    [0, 0],
    [500, 0],
    [0, 500],
  ];
  item.closed = true;
  const styles = { particles: styleFor("snow") };
  assert.equal(candidatesAt([], [item], styles, [100, 100])[0]?.item, item);
  assert.deepEqual(candidatesAt([], [item], styles, [400, 400]), []);
});
