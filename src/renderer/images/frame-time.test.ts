import assert from "node:assert/strict";
import { it } from "node:test";
import { frameDuration, frameIndex, sampleIndices } from "./frame-time.js";

it("preserves short frame delays and distinguishes zero from absent durations", () => {
  assert.equal(frameDuration(8_333), 8_333);
  assert.equal(frameDuration(0), 20_000);
  assert.equal(frameDuration(undefined), 100_000);
});

it("samples a bounded number of frames across the whole loop", () => {
  assert.deepEqual(sampleIndices(3, 64), [0, 1, 2]);
  assert.deepEqual(sampleIndices(8, 4), [0, 2, 4, 7]);
});

it("selects the next frame at a boundary and wraps at the end", () => {
  const frames = [{ endSec: 0.01 }, { endSec: 0.04 }, { endSec: 0.08 }];
  assert.equal(frameIndex(frames, 0.01), 1);
  assert.equal(frameIndex(frames, 0.08), 0);
  assert.equal(frameIndex(frames, -0.01), 2);
});
