import assert from "node:assert/strict";
import { it } from "node:test";
import type { SceneLight } from "../render-cache.js";
import { lightIndex } from "./indices.js";

it("keeps all overlapping lights in draw order across cell boundaries", () => {
  const lights: SceneLight[] = Array.from({ length: 48 }, (_, i) => ({
    x: i * 25 - 200,
    y: i % 2 ? 4 : -4,
    rad: i % 3 ? 42 : 85,
    rgb: [255, 255, 255],
    a: 1,
  }));

  const nearby = lightIndex(lights);

  for (const x of [-86, -1, 0, 85, 511]) {
    const reaches = (light: SceneLight) => Math.hypot(light.x - x, light.y) < light.rad;
    assert.deepEqual(nearby(x, 0).filter(reaches), lights.filter(reaches));
  }

  assert.equal(nearby(0, 1000).length, 0);
});
