import assert from "node:assert/strict";
import { it } from "node:test";
import { containProject } from "../geometry/contain.js";
import { candidatesAt } from "../geometry/picking.js";
import { standaloneFrame } from "../widget/standalone-frame.js";
import { outputFrame } from "./output.js";
import { place, screen, styleFor } from "./scene.js";
import { layer } from "./widget.js";

const size = { width: 1280, height: 720 };
const pointShape = { x: 50, y: 50 };
const item = { ...place("lighting", 0, screen, "light"), contour: "light", pointShape };
const styles = { light: styleFor("lighting") };

it("carries only the normalized point when restricting the beam angle", () => {
  const style = styleFor("lighting");
  const light = style.effect.lighting;
  assert.ok(light);
  Object.assign(light, { angle: 0, beamAngle: 90 });
  const moved = { ...item, pointShape: { ...pointShape, y: 100 } };
  const track = layer(moved, style, size);
  assert.ok("effects" in track);
  assert.deepEqual(track.points, [[0.5, 1]]);
  assert.equal(track.effects[0]?.lighting?.beamAngle, 90);
});

it("trims the automatic canvas to the pixel radius", () => {
  const frame = standaloneFrame(size, [item], styles, false, true);
  assert.equal(frame.width, 300);
  assert.equal(frame.height, 300);
  assert.deepEqual(frame.trim?.box, [640, 360, 1, 1]);
  assert.deepEqual(frame.pads, [150, 149, 149, 150]);
});

it("extends the export past the top edge without cropping the halo", () => {
  const moved = { ...item, pointShape: { ...pointShape, y: 0 } };
  const frame = standaloneFrame(size, [moved], styles);
  assert.deepEqual(frame.pads, [150, 0, 0, 0]);
});

it("keeps the center relative to an OBS source and includes the external glow", () => {
  const target = { ...screen, id: "camera", box: [100, 80, 400, 200] as typeof screen.box };
  const moved = { ...item, target, pointShape: { ...pointShape, x: 100 } };
  const { box } = outputFrame({ items: [moved], styles, key: "camera", level: 1 }, size, true);
  assert.deepEqual(box, [100, 30, 550, 300]);
  const hits = candidatesAt([], [moved], styles, [500, 180]);
  assert.equal(hits[0]?.item?.id, moved.id);
  assert.equal(candidatesAt([], [moved], styles, [100, 80]).length, 0);
});

it("moves the point to keep its radius inside the canvas", () => {
  const edge = { ...item, pointShape: { x: 95, y: 5 } };
  const project = containProject({ items: [edge], styles }, size);
  const fitted = project.items[0];
  assert.ok(fitted);
  assert.deepEqual(fitted.pointShape, { x: 88.28125, y: 20.833333333333336 });
  assert.deepEqual(standaloneFrame(size, [fitted], styles).pads, [0, 0, 0, 0]);
});
