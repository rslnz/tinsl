import assert from "node:assert/strict";
import { it } from "node:test";
import { moveItem } from "./move-item.js";

it("moves a zero-valued slot by index without mutating the original order", () => {
  const slots = Object.freeze([1, 0, 2, 3]);
  assert.deepEqual(moveItem(slots, 1, 3), [1, 2, 3, 0]);
});

it("ignores stale destinations and drops in the current position", () => {
  assert.equal(moveItem(["a", "b"], 0, 2), null);
  assert.equal(moveItem(["a", "b"], 1, 1), null);
});
