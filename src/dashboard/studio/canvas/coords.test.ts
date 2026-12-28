import assert from "node:assert/strict";
import { it } from "node:test";
import { clientToCanvas, pixelDelta } from "./coords.js";

it("cancels opposite drags landing on half pixels at 200% zoom", () => {
  const size = { width: 1920, height: 1080 };
  const forward = pixelDelta(5 / 3, -5 / 3, size);
  const back = pixelDelta(-5 / 3, 5 / 3, size);
  assert.deepEqual(forward, [2, -2]);
  assert.deepEqual(back, [-2, 2]);
});

it("snaps a new point to the output grid at fractional zoom", () => {
  const size = { width: 3840, height: 2160 };
  const rect = { left: 10, top: 20, width: 960, height: 540 } as DOMRect;
  const point = clientToCanvas(35.05, 36.48, rect, size);
  assert.deepEqual(point, [100 / 3, 22]);
});
