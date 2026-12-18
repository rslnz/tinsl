import assert from "node:assert/strict";
import { it } from "node:test";
import { type Placement, place, type Source, screen } from "../../../shared/scene/scene.js";
import { copyToScene } from "./placement.js";

const camera: Source = { id: "cam", name: "Camera", box: [100, 50, 640, 180], z: 2 };
const line: Placement = {
  ...place("lights", 0, screen, "a"),
  points: [
    [0, 100],
    [400, 300],
  ],
  curves: { 0: { outgoing: [20, 8] } },
  closed: false,
  contour: "shared",
};

it("copies a curve to another source with a separate contour and the original style", () => {
  const copy = copyToScene(line, 1, camera, [camera]);
  assert.deepEqual(copy.points, [
    [100, 75],
    [300, 125],
  ]);
  assert.deepEqual(copy.curves?.[0]?.outgoing, [10, 2]);
  assert.equal(copy.closed, false);
  assert.equal(copy.style, line.style);
  assert.ok(copy.contour && copy.contour !== line.contour);
  assert.equal(copy.level, 3);
});

it("preserves a free path at the same position without linking its target", () => {
  const target = { ...screen, id: "path", uid: "old" };
  const copy = copyToScene({ ...line, target, layerAnchor: "old" }, 1, "original", [camera]);
  assert.deepEqual(copy.points, line.points);
  assert.deepEqual(copy.curves, line.curves);
  assert.notEqual(copy.target.uid, target.uid);
  assert.equal(copy.layerAnchor, undefined);
  assert.equal(copy.level, 3);
});

it("keeps an automatic outline behind the destination source", () => {
  const item = { ...place("lights", 0, camera, "a"), level: 1 };
  const copy = copyToScene(item, 1, { ...camera, z: 4 }, []);
  assert.equal(copy.points, undefined);
  assert.equal(copy.level, 3);
});
