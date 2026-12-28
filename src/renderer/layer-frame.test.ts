import assert from "node:assert/strict";
import { it } from "node:test";
import { pixelLayerFrame, widgetScale } from "./layer-frame.js";

it("keeps Auto's one-pixel anchor and its glow in the original padded frame", () => {
  const frame = pixelLayerFrame(
    { width: 1, height: 1 },
    { referenceSize: { w: 300, h: 300 }, pads: [150, 149, 149, 150] },
    2,
  );
  assert.deepEqual(frame, { width: 1, height: 1, scale: 0.5 });
});

it("preserves the OBS scene scale when the output has a different aspect ratio", () => {
  const physical = { width: 1080, height: 1920 };
  const frame = pixelLayerFrame(physical, { referenceSize: { w: 1280, h: 720 } }, 0.5);
  assert.equal(frame.width, 1280);
  assert.equal(frame.height * frame.scale * 0.5, physical.height);
  assert.equal(frame.scale * 0.5, 1080 / 1280);
});

it("keeps sampling in the authored frame on a small output without a reference", () => {
  const frame = { width: 3840, height: 2160 };
  assert.deepEqual(pixelLayerFrame(frame, {}, 1 / 24), { ...frame, scale: 24 });
});

it("bounds logical work for a mismatched reference while preserving physical pixel dimensions", () => {
  const input = { width: 3840, height: 1 };
  const frame = pixelLayerFrame(input, { referenceSize: { w: 1280, h: 720 } }, 1);
  assert.ok(frame.width <= 16384);
  assert.equal(frame.width * frame.scale, input.width);
  assert.equal(frame.height * frame.scale, input.height);
});

it("fits the reference to the tighter axis and bounds extreme playback scales", () => {
  assert.equal(widgetScale({ w: 1280, h: 720 }, 640, 960), 0.5);
  assert.equal(widgetScale({ w: 1280, h: 720 }, 3840, 1080), 1.5);
  assert.equal(widgetScale({ w: 1, h: 1 }, 1920, 1080), 1000);
  assert.equal(widgetScale({ w: 16384, h: 16384 }, 1, 1), 1e-4);
});

it("uses native dimensions without a usable reference", () => {
  assert.equal(widgetScale(undefined, 640, 360), 1);
  assert.equal(widgetScale({ w: 0, h: 720 }, 640, 360), 1);
});
