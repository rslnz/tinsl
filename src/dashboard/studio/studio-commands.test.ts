import assert from "node:assert/strict";
import { it } from "node:test";
import { createCutout, cutoutFrame } from "../../shared/geometry/cutouts.js";
import { orientedFrame } from "../../shared/geometry/oriented-frame.js";
import { rotateTo } from "../../shared/geometry/transform-path.js";
import { blank, changePlacement, type Placement, place, screen } from "../../shared/scene/scene.js";
import { isSceneProject } from "../../shared/scene/validation.js";
import { initialLayout, resizeLayout } from "../../shared/widget/layout.js";
import { pixelDelta } from "./canvas/coords.js";
import { resizeCanvas } from "./studio-commands.js";

const size = { width: 1920, height: 1080 };
const layout = initialLayout(size);
const next = resizeLayout(layout, { width: 1280, height: 540 });
const item: Placement = {
  ...place("lights", blank, screen, ""),
  id: "a",
  contour: "frame",
  points: [
    [80, 120],
    [240, 120],
    [240, 300],
    [80, 300],
  ],
  closed: true,
};

it("shares the mode across a contour without rewriting its vertices or unrelated shapes", () => {
  const other = { ...item, id: "c", contour: "other" };
  const items = [item, { ...item, id: "b" }, other];
  const fixed = changePlacement(items, item, { pixelCanvas: size });
  assert.deepEqual(
    fixed.map((p) => p.pixelCanvas),
    [size, size, undefined],
  );
  const restored = changePlacement(fixed, item, { pixelCanvas: undefined });
  assert.ok(restored.every((p) => !p.pixelCanvas && p.points === item.points));

  const resized = resizeCanvas({ items: fixed, styles: {} }, layout, next);
  assert.deepEqual(resized.items[0]?.points?.[0], [120, 240]);
  assert.deepEqual(resized.items[1]?.points, resized.items[0]?.points);
  assert.equal(resized.items[2]?.points, other.points);
});

it("retains the size of a rotated pixel shape and its cutout across a change in aspect ratio", () => {
  const rotated = { ...item, ...rotateTo(item, size, 33), pixelCanvas: size };
  const cut = createCutout(rotated, size, "rectangle");
  const project = { items: [{ ...rotated, cutouts: [cut] }], styles: {} };
  const [resized] = resizeCanvas(project, layout, next).items;
  assert.ok(resized);
  const frame = orientedFrame(resized, next.size);
  assert.equal(Math.round(frame.width), 240);
  assert.equal(Math.round(frame.height), 270);
  const original = cutoutFrame(rotated, size).toWorld(cut);
  const current = cutoutFrame(resized, next.size).toWorld(cut);
  for (const [i, [x, y]] of original.points.entries()) {
    const point = current.points[i];
    assert.ok(point && Math.abs(x * 1.5 - point[0]) < 1e-8 && Math.abs(y * 2 - point[1]) < 1e-8);
  }
});

it("preserves a pixel point outside a smaller canvas and validates its reference", () => {
  const point = { ...item, points: undefined, pointShape: { x: 80, y: 75 }, pixelCanvas: size };
  const project = { schemaVersion: 2, items: [point], styles: {} };
  const resized = resizeCanvas(project, layout, next);
  assert.deepEqual(resized.items[0]?.pointShape, { x: 120, y: 150 });
  assert.ok(isSceneProject(resized));
  assert.ok(!isSceneProject({ ...resized, schemaVersion: 1 }));
  assert.ok(
    !isSceneProject({ ...project, items: [{ ...point, pixelCanvas: { ...size, width: 0 } }] }),
  );
  assert.deepEqual(resizeCanvas(resized, next, layout).items[0]?.pointShape, point.pointShape);
});

it("snaps motion to output pixels instead of the logical grid", () => {
  assert.deepEqual(pixelDelta(0.65, -0.65, size), [2 / 3, -2 / 3]);
});

it("resizes a rotated percentage contour and its cutout along their own axes", () => {
  const shape = { ...item, ...rotateTo(item, size, 45) };
  const cut = createCutout(shape, size, "rectangle");
  const portrait = resizeLayout(layout, { width: 1080, height: 1920 });
  const project = { items: [{ ...shape, cutouts: [cut] }], styles: {} };
  const resized = resizeCanvas(project, layout, portrait);
  const target = resized.items[0];
  assert.ok(target);

  const before = orientedFrame(shape, size);
  const after = orientedFrame(target, portrait.size);
  assert.ok(Math.abs(before.width / size.width - after.width / portrait.size.width) < 1e-9);
  assert.ok(Math.abs(before.height / size.height - after.height / portrait.size.height) < 1e-9);
  const [cx, cy] = before.at([0.5, 0.5]);
  const [x, y] = after.at([0.5, 0.5]);
  assert.ok(Math.hypot(x - cx, y - cy) < 1e-9);

  const corner = cutoutFrame(target, portrait.size).toWorld(cut).points[1];
  const [u, v] = after.at([0.7, 0.3]);
  assert.ok(corner && Math.hypot(corner[0] - u, corner[1] - v) < 1e-9);

  const restored = resizeCanvas(resized, portrait, layout).items[0];
  assert.ok(restored?.points);
  for (const [i, [a, b]] of shape.points.entries()) {
    const point = restored.points[i];
    assert.ok(point && Math.hypot(point[0] - a, point[1] - b) < 1e-9);
  }
});

it("keeps an asymmetric contour's rotation pivot and handles when resizing the canvas", () => {
  const triangle: Placement = {
    ...item,
    points: [
      [200, 100],
      [600, 100],
      [200, 400],
    ],
    curves: { 0: { outgoing: [60, 12] } },
  };
  const rotated = { ...triangle, ...rotateTo(triangle, size, 45) };
  const fixed = { ...rotated, id: "b", pixelCanvas: size };
  const shapes = resizeCanvas({ items: [rotated, fixed], styles: {} }, layout, next);

  const [relative, absolute] = shapes.items;
  assert.ok(relative && absolute);
  const reset = rotateTo(relative, next.size, 0);
  assert.deepEqual(reset.points, triangle.points);
  assert.deepEqual(reset.curves, triangle.curves);
  const original = rotateTo(absolute, next.size, 0);
  assert.deepEqual(original.points, [
    [300, 200],
    [900, 200],
    [300, 800],
  ]);
  assert.deepEqual(original.curves?.[0]?.outgoing, [90, 24]);
});
