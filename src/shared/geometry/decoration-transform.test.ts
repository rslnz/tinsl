import assert from "node:assert/strict";
import { it } from "node:test";
import { type Box, blank, place, screen } from "../scene/scene.js";
import { createCutout, cutoutFrame } from "./cutouts.js";
import { lineGeometry, preset } from "./decoration-shape.js";
import { decorationBox, remapGeometry, transformBox } from "./decoration-transform.js";
import { orientedFrame, resizeOriented } from "./oriented-frame.js";
import { rotateTo } from "./transform-path.js";

const size = { width: 640, height: 360 };
const frame = place("lights", blank, screen, "a");

it("resizes around the center and allows the frame to cross the edge", () => {
  const half = { ...frame, ...transformBox(frame, size, "Width", 320) };
  assert.deepEqual(decorationBox(half, size), [160, 0, 320, 360]);
  const right = { ...half, ...transformBox(half, size, "X", 400) };
  assert.deepEqual(decorationBox(right, size), [400, 0, 320, 360]);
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
  assert.ok(result && Math.abs(result.length - line.length) < 1e-9);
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

it("preserves the center and length when turning a line taller than the canvas", () => {
  const line = lineGeometry(
    [
      [0, 0],
      [1280, 0],
    ],
    size,
  );
  assert.ok(line);
  const points = line.turn(90);
  assert.equal(lineGeometry(points, size)?.length, 640);
  assert.deepEqual(
    points.map(([, y]) => y),
    [-640, 640],
  );
});

it("keeps a rotated mask inside a resized implicit area with asymmetric insets", () => {
  const from: Box = [0, 0, 400, 200];
  const to: Box = [100, 50, 800, 200];
  const parent = {
    ...place("snow", 0, { ...screen, id: "cam", box: from }, "fog"),
    insets: { Left: 16, Bottom: 8 },
  };
  const mask = createCutout(parent, size, "rectangle");
  const source = cutoutFrame(parent, size);
  const world = source.toWorld(mask);
  const rotated = rotateTo({ ...parent, ...world, closed: true }, size, 45);
  const cut = source.toLocal({ ...world, ...rotated });
  const item = { ...parent, cutouts: [cut] };
  const next = {
    ...item,
    ...remapGeometry(item, { from, to, video: size, kind: "snow" }),
    target: { ...item.target, box: to },
  };
  assert.equal(next.points, undefined);
  assert.deepEqual(next.insets, item.insets);
  const saved = next.cutouts?.[0];
  assert.ok(saved);
  const destination = cutoutFrame(next, size);
  const result = destination.toWorld(saved);
  const frame = orientedFrame({ ...result, closed: true }, size);
  assert.ok(Math.abs(frame.width / destination.width - 0.4) < 1e-8);
  assert.ok(Math.abs(frame.height / destination.height - 0.4) < 1e-8);
  const [a, b] = result.points;
  assert.ok(a && b && Math.abs(b[0] - a[0] - (b[1] - a[1])) < 1e-8);
});
