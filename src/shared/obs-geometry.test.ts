import assert from "node:assert/strict";
import { it } from "node:test";
import { sourceBox } from "./obs-geometry.js";

it("maps a centered source from a 1080p canvas to the editor", () => {
  const box = sourceBox(
    { positionX: 960, positionY: 540, width: 600, height: 300, alignment: 0 },
    { width: 1920, height: 1080 },
  );

  assert.deepEqual(box, [440, 260, 400, 200]);
});

it("subtracts unscaled crop before applying the source scale", () => {
  const box = sourceBox(
    {
      positionX: 10,
      positionY: 20,
      width: 400,
      height: 300,
      sourceWidth: 800,
      sourceHeight: 600,
      cropLeft: 100,
      cropBottom: 40,
      alignment: 5,
    },
    { width: 1280, height: 720 },
  );

  assert.deepEqual(box, [10, 20, 350, 280]);
});

it("uses the inner alignment of a constrained source", () => {
  const box = sourceBox(
    {
      positionX: 0,
      positionY: 0,
      width: 400,
      height: 200,
      boundsType: "OBS_BOUNDS_SCALE_INNER",
      boundsWidth: 200,
      boundsHeight: 200,
      alignment: 5,
    },
    { width: 1280, height: 720 },
  );

  assert.deepEqual(box, [0, 50, 200, 100]);
});
