import assert from "node:assert/strict";
import { it } from "node:test";
import { trackPath } from "../shared/geometry/geometry.js";
import { projectBeam } from "../shared/geometry/lighting-geometry.js";
import { type Strip, strips } from "../shared/geometry/lighting-strips.js";
import { defaultLighting } from "../shared/widget/lighting.js";
import type { DecorEffect, Lighting, Point2D } from "../shared/widget/schema.js";
import { prepareLightStrip } from "./lighting.js";

const light = defaultLighting();

it("keeps an internal reversal stable when moved or followed by a longer section", () => {
  const effect: DecorEffect = {
    id: "fx",
    type: "lighting",
    lighting: light,
    segmentOverrides: { 2: { lighting: { color: "#00ccff" } } },
  };

  function fold(start: number, tip: number, joint: number, end: number) {
    const points: Point2D[] = [
      [start, start],
      [tip, tip],
      [joint, joint],
      [joint, end],
    ];

    const path = trackPath({ id: "l", kind: "path", points, effects: [effect] }, 1920, 1080);
    const [first, next] = strips(effect, light, path.points, false);
    assert.ok(first && next);

    const { key, localStrip } = prepareLightStrip(first, first.left, next);
    return { key, beam: projectBeam(localStrip.points, first.left, light)(1) };
  }

  const original = fold(0.15, 0.35, 0.25, 0.45);
  assert.deepEqual(fold(0.16, 0.36, 0.26, 0.56), original);
  assert.deepEqual(fold(0.16, 0.36, 0.26, 0.46), original);
});

it("ignores signed zero at a joint but distinguishes opposite turns", () => {
  const strip: Strip = {
    light,
    closed: false,
    points: [
      [0, 0],
      [100, 0],
    ],
  };

  const reverse = (y: number) =>
    prepareLightStrip(strip, true, {
      ...strip,
      points: [
        [100, 0],
        [0, y],
      ],
    });

  const exact = reverse(0);
  assert.equal(exact.corner?.arc, Math.PI);
  assert.deepEqual(reverse(-1e-12), exact);
  assert.equal(reverse(-0.0001).corner, undefined);
  assert.notEqual(reverse(-0.0001).key, exact.key);
});

it("uses the requested side even when a closed figure eight changes winding after translation", () => {
  function key(start: number, end: number, side: Lighting["side"]) {
    const x = start * 1920,
      y = start * 1080,
      r = end * 1920,
      b = end * 1080;
    const path: Point2D[] = [
      [x, y],
      [r, b],
      [x, b],
      [r, y],
    ];

    const [strip] = strips({ id: "fx", type: "lighting" }, { ...light, side }, path, true);
    assert.ok(strip);
    return prepareLightStrip(strip, strip.left).key;
  }

  const outside = key(0.15, 0.35, "outside");
  assert.equal(key(0.16, 0.36, "outside"), outside);
  assert.notEqual(key(0.16, 0.36, "inside"), outside);
});
