import assert from "node:assert/strict";
import { it } from "node:test";
import { nextPick } from "./picking.js";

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
