import assert from "node:assert/strict";
import { it } from "node:test";
import { inRange, measurePath, roundedPath, splitRanges } from "./contour.js";
import { circleBox } from "./decoration-shape.js";
import { blank, changePlacement, H, layer, place, screen, styleFor, W } from "./scene.js";
import { aspectOf, preset, rotateContour, upgradeContours } from "./widget-contour.js";
import { isDecorTrack, type Point2D } from "./widget-schema.js";

const size = { width: 1024, height: 768 };
const rect = preset("rectangle", size).points ?? [];
const line: Point2D[] = [
  [0, 0],
  [100, 0],
];
const base = place("lights", blank, screen, "lights");

it("draws a physical circle from four rounded corners on a non-square canvas", () => {
  const [x, y, w, h] = circleBox(size);
  const vertices: Point2D[] = [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
  const path = roundedPath(vertices, true, 100, aspectOf(size));

  for (const [px, py] of path) {
    const radius = Math.hypot((px / W - 0.5) * size.width, (py / H - 0.5) * size.height);
    assert.ok(Math.abs(radius - size.height / 2) < 1e-5);
  }
});

it("joins curves to both ends of a rounded corner without doubling back", () => {
  const path = roundedPath(
    [
      [0, 0],
      [100, 0],
      [100, 100],
    ],
    false,
    100,
    1,
    undefined,
    { 0: { outgoing: [25, 0] }, 2: { incoming: [0, -25] } },
  );

  for (const [i, [x, y]] of path.entries()) {
    const prev = path[i - 1];
    if (prev) assert.ok(x >= prev[0] - 1e-8 && y >= prev[1] - 1e-8);
  }
});

it("preserves the rounded outline at a split seam", () => {
  const open = roundedPath([...rect, ...rect.slice(0, 1)], false, 60, 1);
  const closed = roundedPath(rect, true, 60, 1);
  assert.deepEqual(open, [...closed, ...closed.slice(0, 1)]);
});

it("scales and rotates around the contour center", () => {
  const result = rotateContour(
    [
      [440, 360],
      [840, 360],
    ],
    { width: W, height: H },
    90,
    0.5,
  );
  assert.deepEqual(result, [
    [640, 260],
    [640, 460],
  ]);
});

it("moves linked decorations without changing their individual look or visibility", () => {
  const a = { ...base, points: line, contour: "a" };
  const b = { ...a, id: "b", style: "b" };
  const independent = { ...b, id: "c", contour: "c" };
  const [, linked, other] = changePlacement([a, b, independent], a, {
    points: rect,
    closed: true,
    rounding: 25,
    hidden: true,
  });

  assert.deepEqual(linked, { ...b, points: rect, closed: true, rounding: 25 });
  assert.deepEqual(other, independent);
});

it("measures range boundaries by arc length across a corner", () => {
  const path = measurePath(
    [
      [0, 0],
      [100, 0],
      [100, 200],
    ],
    false,
    2,
  );
  assert.deepEqual(path.at(0.75), [100, 100]);
  assert.equal(path.nearest([102, 100]), 0.75);
});

it("does not create another style range when inserting a point", () => {
  const split = splitRanges(
    [
      [0, 0],
      [40, 0],
      [100, 0],
    ],
    false,
    1,
    [[0.2, 0.6]],
  );
  assert.deepEqual(split.indices, [-1, 0, 0, -1]);
});

it("supports ranges straddling the start of a closed contour", () => {
  assert(inRange([0.8, 0.1], 0.9));
  assert(inRange([0.8, 0.1], 0.05));
});

it("restores old side overrides with the same style", () => {
  const style = styleFor("lights");
  style.effect.segmentOverrides = { 1: { size: 57 } };
  const item = { ...base, offset: 0 };
  const project = upgradeContours(
    { items: [item], styles: { lights: style } },
    { width: 100, height: 100 },
  );
  const current = project.items[0],
    restored = project.styles.lights;
  assert.ok(current && restored);
  assert.equal(current.ranges, undefined);
  const track = layer(current, restored);
  assert.ok(isDecorTrack(track));
  assert.equal(track.effects?.[0]?.segmentOverrides?.[1]?.size, 57);
});

it("turns saved range boundaries into editable nodes", () => {
  const style = styleFor("lights");
  style.effect.segmentOverrides = { 0: { size: 53 } };
  const item = {
    ...base,
    contour: "a",
    points: line,
    closed: false,
    ranges: [[0.2, 0.7] as Point2D],
  };
  const project = upgradeContours({ items: [item], styles: { lights: style } }, size);
  assert.deepEqual(project.items[0]?.points, [
    [0, 0],
    [20, 0],
    [70, 0],
    [100, 0],
  ]);
  assert.deepEqual(project.styles.lights?.effect.segmentOverrides, { 1: { size: 53 } });
});

it("shares restored nodes across linked decorations without sharing their styles", () => {
  const style = styleFor("lights");
  style.effect.segmentOverrides = { 0: { size: 53 } };
  const item = {
    ...base,
    contour: "a",
    points: line,
    closed: false,
    ranges: [[0.2, 0.7] as Point2D],
  };
  const linked = { ...item, style: "other", id: "other", ranges: [] };
  const project = upgradeContours(
    { items: [item, linked], styles: { lights: style, other: styleFor("lights") } },
    size,
  );
  assert.deepEqual(project.items[0]?.points, project.items[1]?.points);
  assert.equal(project.styles.other?.effect.segmentOverrides?.[1], undefined);
});
