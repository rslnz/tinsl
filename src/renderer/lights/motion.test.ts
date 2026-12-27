import assert from "node:assert/strict";
import { it } from "node:test";
import { blinkFor } from "./motion.js";

it("scales a smooth breathing pulse by cycles per minute", () => {
  const alpha = (seconds: number, cycles: number, blinkSmooth = 75) =>
    blinkFor({ blinkMode: "breathe", depth: 100, cycles, blinkSmooth }, seconds, 1)(0);

  const fading = alpha(0.25, 30);
  assert.ok(alpha(0.25, 30, 100) < fading && fading < 1);
  assert.equal(alpha(0.125, 60), fading);
  assert.equal(alpha(0.5, 60), 0);
});

it("uses zone phase zero instead of spatial phase for a zoned curtain", () => {
  const wave = { blinkMode: "wave", depth: 100, blinkSmooth: 0 } as const;
  const zone = blinkFor({ ...wave, waveOrigin: "zone" }, 0, 1);
  const contour = blinkFor({ ...wave, waveOrigin: "contour" }, 0, 1);
  assert.equal(zone(2, 0, 1, true, 30 * Math.PI, 0), 1);
  assert.equal(contour(2, 0, 1, true, 30 * Math.PI, 0), 0);
});

it("alternates whole strands unless the target is an individual bulb", () => {
  const mode = { blinkMode: "alternate", depth: 75, blinkSmooth: 100 } as const;
  const strands = blinkFor(mode, 0, 1);
  const bulbs = blinkFor({ ...mode, blinkTarget: "bulb" }, 0, 1);
  assert.equal(strands(0, 0, 1, true), 1);
  assert.equal(bulbs(0, 0, 1, true), 0.25);
});

it("randomizes bulbs separately unless the strand shares a phase", () => {
  const mode = { blinkMode: "random", blinkSmooth: 100 } as const;
  const bulbs = blinkFor(mode, 0, 42);
  const strands = blinkFor({ ...mode, blinkTarget: "strand" }, 0, 42);
  assert.notEqual(bulbs(1, 0, 1, true), bulbs(1, 0, 2, true));
  assert.equal(strands(1, 0, 1, true), strands(1, 0, 2, true));
});
