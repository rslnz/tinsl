import assert from "node:assert/strict";
import { it } from "node:test";
import { H, W } from "../scene/scene.js";
import type { Point2D } from "../widget/schema.js";
import {
  initialPath,
  joinAnchor,
  joinPath,
  midpoint,
  movePath,
  pathVertices,
  remapSections,
} from "./path-edit.js";

const a: Point2D = [30, 20],
  b: Point2D = [60, 40],
  c: Point2D = [120, 0];
const path = [a, b, c];

it("starts with one centered horizontal segment", () => {
  const [start, end] = initialPath();
  assert.ok(start && end);
  assert.deepEqual(midpoint(start, end), [W / 2, H / 2]);
  assert.equal(start[1], end[1]);
});

it("moves a point outside the canvas without moving its neighbors", () => {
  assert.deepEqual(movePath(path, 1, -90, 1000), [a, [-30, 1040], c]);
});

it("moves the whole path across the canvas edge without changing its shape", () => {
  assert.deepEqual(movePath(path, null, -90, 10), [
    [-60, 30],
    [-30, 50],
    [30, 10],
  ]);
});

it("inherits the split section and shifts later overrides", () => {
  assert.deepEqual(remapSections({ 0: "red", 1: "blue" }, path, [a, midpoint(a, b), b, c]), {
    0: "red",
    1: "red",
    2: "blue",
  });
});

it("drops the deleted segment when merging two sections", () => {
  assert.deepEqual(remapSections({ 0: "red", 1: "blue" }, path, [a, c]), { 0: "red" });
});

it("splits a loop into two independent ends without dropping the closing segment", () => {
  const open = pathVertices(path, true);

  assert.deepEqual(open, [a, b, c, a]);
  assert.notEqual(open[0], open.at(-1));
  assert.deepEqual(joinPath(open), path);
});

it("preserves distinct vertices on first closure", () => {
  const open = [...path, [110, 70] as Point2D];

  assert.deepEqual(joinPath(open), open);
});

it("rejoins the moved end at the stationary end in either direction", () => {
  const open = pathVertices(path, true);

  for (const index of [0, 3]) {
    const moved = movePath(open, index, 12, 24);
    const anchor = joinAnchor(open, moved, "start");
    assert.deepEqual(joinPath(moved, anchor), path);
  }
});

it("retains section settings through a split and rejoin", () => {
  const closed = pathVertices(path, true);
  const moved = movePath(closed, 0, 25, 20);
  const sections = { 0: "blue", 1: "yellow", 2: "red" };

  assert.deepEqual(
    remapSections(sections, moved, pathVertices(joinPath(moved, "end"), true)),
    sections,
  );
});
