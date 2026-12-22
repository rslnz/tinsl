import assert from "node:assert/strict";
import { it } from "node:test";
import { createAtmosphereLayer } from "../../shared/widget/schema.js";
import { groupStrength, particleGroups } from "./entrainment.js";

const layer = createAtmosphereLayer("snow");
const flake = { x: 49, y: 50, vx: 90, vy: 10 };
const neighbor = { ...flake, x: 51 };
it("requires at least two nearby particles traveling with the flow", () => {
  for (const particles of [
    [flake],
    [flake, { ...neighbor, vx: -90 }],
    [flake, { ...neighbor, x: 88 }],
  ]) {
    const groups = particleGroups(particles, layer, 100, 100, 25);
    assert.equal(groupStrength(groups, 50, 50, 1, 0), 0);
  }
});
it("reveals the gust between cells and fades it away from the group", () => {
  const groups = particleGroups([flake, neighbor], layer, 100, 100, 25);
  const center = groupStrength(groups, 50, 50, 1, 0);
  const edge = groupStrength(groups, 50, 60, 1, 0);
  assert.ok(center > 0.9 && edge > 0 && edge < center);
  assert.equal(groupStrength(groups, 50, 50, -1, 0), 0);
});
it("does not count particles inside an exclusion or outside the shape", () => {
  const masked = particleGroups(
    [flake, neighbor, { ...neighbor, x: 57 }],
    {
      ...layer,
      clipPath: [
        [0, 0],
        [0.55, 0],
        [0.55, 1],
        [0, 1],
      ],
      cutouts: [
        {
          points: [
            [0, 0],
            [0.5, 0],
            [0.5, 1],
            [0, 1],
          ],
          softness: 0,
        },
      ],
    },
    100,
    100,
    25,
  );
  assert.equal(groupStrength(masked, 50, 50, 1, 0), 0);
});

it("excludes neighbors that have not been lifted by a gust", () => {
  const groups = particleGroups(
    [
      { ...flake, lift: 1 },
      { ...neighbor, lift: 0 },
    ],
    layer,
    100,
    100,
    25,
  );
  assert.equal(groupStrength(groups, 50, 50, 1, 0), 0);
});
