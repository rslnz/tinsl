import assert from "node:assert/strict";
import { it } from "node:test";
import { createAtmosphereLayer } from "../../shared/widget/schema.js";
import { atmosphereArea, isFrameClip } from "./area.js";

it("recognizes the full frame with or without an explicit clip", () => {
  assert.ok(isFrameClip());
  assert.ok(
    isFrameClip([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]),
  );
});

it("keeps partial clips isolated even when their bounds span the frame", () => {
  assert.equal(
    isFrameClip([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0.75],
    ]),
    false,
  );
});

it("extends the simulation into padding while keeping the cutout in place", () => {
  const layer = createAtmosphereLayer("snow");
  layer.clipPath = [
    [-1, 0],
    [1, 0],
    [1, 1],
  ];
  layer.cutouts = [
    {
      points: [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
      softness: 0,
    },
  ];
  const area = atmosphereArea(layer, 25, 0, 100, 80, 125, 80);
  assert.equal(atmosphereArea(layer, 25, 0, 100, 80, 125, 80).layer, area.layer);
  assert.equal(atmosphereArea(layer, 10, 0, 100, 80, 125, 80).width, 110);
  assert.equal(area.width, 125);
  assert.equal(area.x, -25);
  assert.deepEqual(area.layer.cutouts?.[0]?.points[0], [0.2, 0]);
});
