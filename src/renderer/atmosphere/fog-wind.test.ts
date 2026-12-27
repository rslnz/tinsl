import assert from "node:assert/strict";
import { it } from "node:test";
import { createAtmosphereLayer } from "../../shared/widget/schema.js";
import { fogSine } from "./fog.js";
import { createFogGrid, fogWindStep, sampleFogGrid } from "./fog-wind.js";
import { velocity, windField, windOf } from "./wind.js";

const layer = { ...createAtmosphereLayer("fog"), gusts: 90, swirl: 80 };
const wind = windOf(layer, 1920, 1080, 42);

it("wraps the fog sine table across negative angles and full turns", () => {
  for (let i = -8193; i <= 8193; i++) {
    const angle = ((i + 0.5) * Math.PI) / 2048;
    assert.ok(Math.abs(fogSine(angle) - Math.sin(angle)) < 4e-7);
  }
});

it("reserves coarse wind samples for broad gusts on large layers", () => {
  const wide = windOf({ ...layer, windScaleMin: 200, windScale: 250 }, 1920, 1080, 42);
  const narrow = windOf({ ...layer, windScaleMin: 25 }, 1920, 1080, 42);
  const hd = windOf({ ...layer, windScaleMin: 200, windScale: 250 }, 1280, 720, 42);
  const cropped = windOf(
    {
      ...layer,
      clipPath: [
        [0, 0],
        [1, 0],
        [1, 0.3],
      ],
    },
    1920,
    1080,
    42,
  );

  assert.equal(fogWindStep(wide, 6), 3);
  assert.equal(fogWindStep(hd, 4), 2);
  assert.equal(fogWindStep(wind, 6), 2);
  assert.equal(fogWindStep(narrow, 6), 1);

  const small = windOf({ ...layer, windScaleMin: 240, windScale: 250 }, 600, 600, 42);
  assert.equal(fogWindStep(small, 2.5), 1);
  assert.equal(fogWindStep(cropped, 6), 1);
});

it("accounts for the reduced short axis of a panoramic mask", () => {
  const layerWind = windOf({ ...layer, windScaleMin: 250, windScale: 250 }, 1920, 1080, 42);
  assert.equal(fogWindStep(layerWind, 9.01), 1);
  assert.equal(fogWindStep(layerWind, 9), 2);
  assert.equal(fogWindStep(layerWind, 6.75), 3);
});

it("samples every point of a partial grid and preserves exact velocity at its knots", () => {
  const grid = createFogGrid(319, 3);
  const field = windField(wind, 1);
  let count = 0;
  let moving = false;

  sampleFogGrid(grid, field, 6, 6, 179, (x, y, vx, vy) => {
    assert.equal(y * 319 + x, count++);
    assert.ok(Number.isFinite(vx) && Number.isFinite(vy));
    if (x % 3 || y % 3) return;
    const direct = velocity(0, field, x * 6, y * 6);
    assert.equal(vx, direct.vx);
    assert.equal(vy, direct.vy);
    if (vx || vy) moving = true;
  });

  assert.ok(moving);
  assert.equal(count, 319 * 179);
});

it("discards the previous wind when reusing interpolation rows", () => {
  const grid = createFogGrid(16, 2);
  sampleFogGrid(grid, windField(wind, 1), 120, 90, 12, () => {});
  sampleFogGrid(grid, [], 120, 90, 12, (_, __, vx, vy) => {
    assert.equal(vx, 0);
    assert.equal(vy, 0);
  });
});
