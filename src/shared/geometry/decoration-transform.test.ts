import assert from "node:assert/strict";
import { it } from "node:test";
import { blank, place, screen } from "../scene/scene.js";
import { preset } from "../widget/contour.js";
import { lineGeometry } from "./decoration-shape.js";
import { decorationBox, transformBox } from "./decoration-transform.js";
import { dimensionLimits, orientedFrame, resizeOriented } from "./oriented-frame.js";
import { rotateTo } from "./transform-path.js";

const size = { width: 640, height: 360 };
const frame = place("lights", blank, screen, "a");

it("resizes around the center and keeps the frame inside the canvas", () => {
  const half = { ...frame, ...transformBox(frame, size, "Width", 320) };
  assert.deepEqual(decorationBox(half, size), [160, 0, 320, 360]);
  const right = { ...half, ...transformBox(half, size, "X", 400) };
  assert.deepEqual(decorationBox(right, size), [320, 0, 320, 360]);
});

it("translates all path points in physical pixels", () => {
  const item = {
    ...frame,
    points: [
      [0, 30],
      [50, 100],
      [100, 0],
    ] as [number, number][],
  };
  assert.deepEqual(transformBox(item, size, "X", 24).points, [
    [48, 30],
    [98, 100],
    [148, 0],
  ]);
});

it("rotates a short line without changing length", () => {
  const line = lineGeometry(
    [
      [500, 300],
      [700, 300],
    ],
    size,
  );
  assert.ok(line);
  const result = lineGeometry(line.turn(45), size);
  assert.equal(result?.angle, 45);
  assert.equal(result?.length, line.length);
});

it("restores the original rectangle after successive absolute rotations", () => {
  const item = { ...frame, ...preset("rectangle", size) };
  const a = { ...item, ...rotateTo(item, size, 45) };
  const b = { ...a, ...rotateTo(a, size, 90) };
  assert.equal(b.rotation, 90);
  assert.deepEqual(b.points, rotateTo(item, size, 90).points);
  assert.deepEqual(rotateTo(b, size, 0).points, item.points);
  assert.equal(rotateTo(item, size, 195).rotation, -165);
});

it("locks either dimension to the same ratio within the canvas", () => {
  const item = { ...frame, ...preset("rectangle", size), lockRatio: true };
  const half = { ...item, ...transformBox(item, size, "Width", 320) };
  assert.deepEqual(decorationBox(half, size), [160, 90, 320, 180]);
  const resized = { ...half, ...transformBox(half, size, "Height", 270) };
  assert.deepEqual(decorationBox(resized, size), [80, 45, 480, 270]);
});

it("resizes along the rotated width while keeping the opposite edge fixed", () => {
  const video = { width: 480, height: 720 };
  const shape = { ...frame, ...preset("rectangle", video), rounding: 100 };
  const narrow = { ...shape, ...transformBox(shape, video, "Width", 360) };
  const base = { ...narrow, ...transformBox(narrow, video, "Height", 270) };
  const item = { ...base, ...rotateTo(base, video, 56) };
  const before = orientedFrame(item, video);
  assert.equal(Math.round(before.width), 360);
  assert.equal(Math.round(before.height), 270);
  const [x, y] = before.at([0, 0.5]);
  const delta = resizeOriented(
    item,
    video,
    [1, 0.5],
    [(-60 * before.c * 1280) / 480, -60 * before.s],
    false,
    false,
  );
  const next = orientedFrame({ ...item, ...delta }, video);
  assert.equal(Math.round(next.width), 300);
  assert.equal(Math.round(next.height), 270);
  const [u, v] = next.at([0, 0.5]);
  assert.ok(Math.hypot(x - u, y - v) < 1e-7);
});

it("uses local dimensions for linked numeric edits after rotation", () => {
  const base = { ...frame, ...preset("rectangle", size), lockRatio: true };
  const item = { ...base, ...rotateTo(base, size, 90) };
  const scaled = { ...item, ...transformBox(item, size, "Width", 240) };
  const result = orientedFrame(scaled, size);
  assert.deepEqual([result.width, result.height].map(Math.round), [240, 135]);
});

it("uses the vertical canvas limit for the width of a quarter-turned rectangle", () => {
  const item = { ...frame, ...preset("rectangle", size) };
  const turned = { ...item, ...rotateTo(item, size, 90) };
  const limits = dimensionLimits(turned, size);
  assert.equal(Math.round(limits.width), size.height);
  assert.equal(Math.round(limits.height), size.width);
});
