import assert from "node:assert/strict";
import test from "node:test";
import { smoothPolyline } from "./geometry.js";
import type { PathPoint } from "./widget-schema.js";

test("open 3-point smoothPolyline traces an exact circular semicircle", () => {
  const pts: PathPoint[] = [
    [0, 100],
    [100, 0],
    [200, 100],
  ];
  const curve = smoothPolyline(pts, false);
  assert.ok(curve.length > 10);
  for (const [x, y] of curve) {
    const r = Math.hypot(x - 100, y - 100);
    assert.ok(Math.abs(r - 100) < 0.01, `expected radius 100, got ${r}`);
  }
});

test("closed 4-point smoothPolyline traces an exact circle", () => {
  const pts: PathPoint[] = [
    [100, 0],
    [200, 100],
    [100, 200],
    [0, 100],
  ];
  const curve = smoothPolyline(pts, true);
  assert.ok(curve.length > 20);
  for (const [x, y] of curve) {
    const r = Math.hypot(x - 100, y - 100);
    assert.ok(Math.abs(r - 100) < 0.01, `expected radius 100, got ${r}`);
  }
});

test("collinear 3-point smoothPolyline degrades cleanly to straight line", () => {
  const pts: PathPoint[] = [
    [0, 50],
    [100, 50],
    [200, 50],
  ];
  const curve = smoothPolyline(pts, false);
  for (const [, y] of curve) {
    assert.ok(Math.abs(y - 50) < 1e-6);
  }
});

test("sharp corners keep straight segments between sharp vertices", () => {
  const pts: PathPoint[] = [
    [0, 0, 1],
    [100, 0, 1],
    [100, 100],
  ];
  const curve = smoothPolyline(pts, false);
  assert.deepEqual(curve[0], [0, 0]);
  assert.deepEqual(curve[1], [100, 0]);
});

test("narrow squished 3-point arch stays smooth and bounded without ballooning", () => {
  const pts: PathPoint[] = [
    [0, 200],
    [10, 0],
    [20, 200],
  ];
  const curve = smoothPolyline(pts, false);
  assert.ok(curve.length > 10);
  for (const [x, y] of curve) {
    assert.ok(x >= -1 && x <= 21, `x out of bounds: ${x}`);
    assert.ok(y >= -1 && y <= 201, `y out of bounds: ${y}`);
  }
});
