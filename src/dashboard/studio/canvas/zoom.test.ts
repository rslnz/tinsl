import assert from "node:assert/strict";
import { it } from "node:test";
import { fitScale, gestureScale, initialView, readView, zoomStep } from "./zoom.js";

it("opens each new widget in fit mode regardless of the previous zoom", () => {
  const first = initialView();
  first.zoom = 2;
  assert.deepEqual(initialView(), { zoom: "fit", x: 0, y: 0 });
});

it("keeps small widgets at actual size until manually enlarged", () => {
  const scale = fitScale({ width: 160, height: 90 }, { width: 800, height: 600 });
  assert.equal(scale, 1);
  assert.equal(zoomStep(scale, 1), 1.25);
});

it("fits both landscape and portrait frames using their limiting dimension", () => {
  const available = { width: 500, height: 400 };
  assert.equal(fitScale({ width: 1000, height: 500 }, available), 0.5);
  assert.equal(fitScale({ width: 300, height: 500 }, available), 0.8);
});

it("steps out of a fitted scale in either direction", () => {
  assert.equal(zoomStep(0.82, 1), 1);
  assert.equal(zoomStep(0.82, -1), 0.75);
});

it("stops zooming at each limit", () => {
  assert.equal(zoomStep(4, 1), 4);
  assert.equal(zoomStep(0.01, -1), 0.01);
});

it("accumulates small pinch deltas without jumping to a preset", () => {
  const next = gestureScale(1, -1);
  assert.ok(next > 1 && next < 1.01);
  assert.ok(Math.abs(gestureScale(next, -1) - gestureScale(1, -2)) < 1e-12);
  assert.ok(Math.abs(gestureScale(next, 1) - 1) < 1e-12);
});

it("limits sudden wheel spikes and respects zoom bounds", () => {
  assert.equal(gestureScale(1, -1000), gestureScale(1, -40));
  assert.equal(gestureScale(4, -10), 4);
  assert.equal(gestureScale(0.01, 10), 0.01);
});

it("restores the fitted viewport only for the matching canvas", () => {
  const view = { zoom: "fit", scale: 0.406, x: 24, y: 0, width: 780, height: 600 };
  const raw = JSON.stringify({ ...view, key: "frame" });
  assert.deepEqual(readView(raw, "frame"), view);
  assert.equal(readView(raw, "line"), undefined);
});

it("ignores invalid saved zoom levels", () => {
  const raw = JSON.stringify({
    key: "frame",
    zoom: 0,
    scale: 1,
    x: 0,
    y: 0,
    width: 800,
    height: 600,
  });
  assert.equal(readView(raw, "frame"), undefined);
});

it("ignores a viewport measured while the preview was hidden", () => {
  const raw = JSON.stringify({
    key: "frame",
    zoom: "fit",
    scale: 1,
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  });
  assert.equal(readView(raw, "frame"), undefined);
});
