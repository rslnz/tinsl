import assert from "node:assert/strict";
import { it } from "node:test";
import { poolDestination } from "./pool-position.js";

const grid = {
  left: 10,
  count: 2,
  slots: [
    { left: 10, width: 30, top: 10, bottom: 40 },
    { left: 45, width: 30, top: 10, bottom: 40 },
    { left: 10, width: 30, top: 45, bottom: 75 },
  ],
};

it("treats a separate row containing only the add button as the end of the pool", () => {
  assert.equal(poolDestination(grid, 0, 32, 60), 1);
});

it("keeps the original slot when released outside the rows", () => {
  assert.equal(poolDestination(grid, 1, 15, 88), 1);
});
