import assert from "node:assert/strict";
import test from "node:test";
import type { PathPoint } from "../widget/schema.js";
import { smoothPolyline } from "./geometry.js";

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
    assert.ok(Math.abs(r - 100) < 0.05, `expected radius ~100, got ${r}`);
  }
});

test("closed 4-point smoothPolyline traces a circle and squishes into an exact ellipse", () => {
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
    assert.ok(Math.abs(r - 100) < 0.05, `expected radius ~100, got ${r}`);
  }

  // Non-uniform vertical squish by 0.5x must produce an exact ellipse (rx=100, ry=50)
  const squished: PathPoint[] = pts.map(([x, y]) => [x, y * 0.5]);
  const ellipse = smoothPolyline(squished, true);
  for (const [x, y] of ellipse) {
    const norm = Math.hypot((x - 100) / 100, (y - 50) / 50);
    assert.ok(Math.abs(norm - 1) < 0.001, `expected ellipse norm ~1, got ${norm}`);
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

test("partial vertex roundness interpolates smoothly between straight chord and circle", () => {
  const fullPts: PathPoint[] = [
    [100, 0],
    [200, 100],
    [100, 200],
    [0, 100],
  ];
  const halfPts: PathPoint[] = [
    [100, 0, 0.5],
    [200, 100, 0.5],
    [100, 200, 0.5],
    [0, 100, 0.5],
  ];
  const fullCurve = smoothPolyline(fullPts, true);
  const halfCurve = smoothPolyline(halfPts, true);
  const midFull = fullCurve[Math.floor(fullCurve.length / 8)] as [number, number];
  const midHalf = halfCurve[Math.floor(halfCurve.length / 8)] as [number, number];
  const rFull = Math.hypot(midFull[0] - 100, midFull[1] - 100);
  const rHalf = Math.hypot(midHalf[0] - 100, midHalf[1] - 100);
  // Straight diamond midpoint has radius ~70.7, full circle has radius 100
  assert.ok(rHalf > 75 && rHalf < rFull - 5, `expected intermediate radius, got ${rHalf}`);
});
