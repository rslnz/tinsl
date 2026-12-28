import assert from "node:assert/strict";
import { it } from "node:test";
import { isLightingPatch } from "./lighting.js";
import { isNeonSection } from "./neon.js";
import { createAtmosphereLayer } from "./schema.js";
import { isWidgetConfig, validDecoration } from "./validation.js";

it("rejects malformed frame and layer geometry before rendering", () => {
  const layer = createAtmosphereLayer("snow");
  const widget = { id: "id", type: "canvas", layers: [layer] };
  assert.ok(isWidgetConfig(widget));
  for (const patch of [
    { pads: [0, 1] },
    { referenceSize: { w: 0, h: 10 } },
    { layers: [{ ...layer, clipPath: [[0, NaN]] }] },
    { layers: [{ ...layer, density: "many" }] },
    { layers: [{ ...layer, pixelFrame: { width: 0, height: 720 } }] },
    { layers: [{ ...layer, rotationFrame: { aspect: 1, angle: 45, center: [0] } }] },
    { layers: [{ id: "a", points: [[0]], effects: [] }] },
  ])
    assert.ok(!isWidgetConfig({ ...widget, ...patch }));
});

it("accepts unmarked canvas data but rejects invalid and newer schema versions", () => {
  const canvas = { type: "canvas", id: "id", layers: [] };
  assert.ok(isWidgetConfig(canvas));
  assert.ok(isWidgetConfig({ ...canvas, schemaVersion: 1 }));
  assert.ok(isWidgetConfig({ ...canvas, schemaVersion: 2 }));
  for (const schemaVersion of [null, 0, "1", 3])
    assert.ok(!isWidgetConfig({ ...canvas, schemaVersion }));
});

it("accepts a structured clone with an undefined decoration version", () => {
  const clone = structuredClone({ schemaVersion: undefined, id: "id", type: "canvas", layers: [] });
  assert.ok(isWidgetConfig(clone));
});

it("applies field rules only to supplied overrides and keeps the neon section allowlist", () => {
  assert.ok(isLightingPatch({ savedMotion: undefined, extension: true }));
  assert.ok(!isLightingPatch({ distance: undefined }));
  assert.ok(isNeonSection({ width: 4, lineColors: undefined }));
  assert.ok(!isNeonSection({ width: 4, extension: true }));
});

it("validates effect settings inherited from a custom prototype", () => {
  const effect = { id: "a", type: "garland" };
  Object.setPrototypeOf(effect, { size: "large" });
  assert.ok(!validDecoration(effect));
});

it("accepts legacy string settings and rejects non-finite values on the same effect", () => {
  const effect = { id: "line", type: "garland", mounting: "legacy", custom: { scale: 1 } };
  const canvas = {
    id: "w",
    type: "canvas",
    layers: [{ id: "track", kind: "path", effects: [effect] }],
  };

  assert.ok(isWidgetConfig(canvas));

  Object.assign(effect, { size: Infinity });
  assert.ok(!isWidgetConfig(canvas));
});

it("allows a third coordinate only on path points and shares IDs across layer types", () => {
  const points = [[1, 2, 3]];
  const track = { id: "a", points, effects: [] };
  const snow = createAtmosphereLayer("b");
  const canvas = { type: "canvas", id: "w", layers: [track, snow] };
  assert.ok(isWidgetConfig(canvas));
  assert.ok(!isWidgetConfig({ ...canvas, layers: [{ ...snow, clipPath: points }] }));
  assert.ok(!isWidgetConfig({ ...canvas, layers: [track, { ...snow, id: track.id }] }));
});
