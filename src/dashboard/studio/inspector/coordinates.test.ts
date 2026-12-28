import assert from "node:assert/strict";
import { it } from "node:test";
import { pixelBox } from "../../../shared/geometry/decoration-transform.js";
import { pointFromPosition, pointPosition } from "../../../shared/geometry/point-shape.js";
import { place, type Source, screen } from "../../../shared/scene/scene.js";
import { coordinateAxis, coordinateSpace } from "./coordinates.js";

it("formats rounded pixels without quantizing the underlying percentage", () => {
  const percent = coordinateAxis("%", 1920);
  const pixels = coordinateAxis("px", 1920);
  const width = percent.parse("33,35");
  assert.ok(width !== undefined);
  assert.equal(pixels.display(width), 640);
  assert.equal(percent.display(width), 33.35);
  assert.equal(pixels.parse("33.35%"), width);
  assert.equal(percent.parse("100 px"), 100);
  assert.equal(percent.parse("10px%"), undefined);
});

it("uses the OBS source origin for positions and its dimensions for lengths", () => {
  const camera: Source = { ...screen, id: "camera", box: [320, 180, 640, 360] };
  const item = place("lights", 0, camera, "shape");
  const size = { width: 2560, height: 1440 };
  const space = coordinateSpace(item, size);
  assert.equal(space.x.parse("-5"), 576);
  assert.equal(space.y.parse("10"), 432);
  assert.equal(space.width.parse("110"), 1408);
  assert.equal(space.diameter.parse("50"), 360);
  const px = coordinateSpace({ ...item, pixelCanvas: size }, size);
  assert.equal(px.x.display(576), -64);
  assert.equal(px.y.display(432), 72);
});

it("edits custom-area points relative to the scene while storing them locally", () => {
  const area: Source = { ...screen, id: "area", box: [320, 180, 640, 360] };
  const item = place("lighting", 0, area, "point");
  const size = { width: 1920, height: 1080 };
  const point = { x: 50, y: 50 };
  const box = pixelBox(area.box, size);
  const [x, y] = pointPosition(box, point);
  const space = coordinateSpace(item, size);
  assert.equal(space.x.display(x), 50);
  assert.equal(space.y.display(y), 50);
  assert.equal(coordinateSpace({ ...item, pixelCanvas: size }, size).x.display(x), 960);

  const next = space.x.parse("0");
  assert.ok(next !== undefined);
  assert.deepEqual(pointFromPosition(box, [next, y], point), { x: -50, y: 50 });
});
