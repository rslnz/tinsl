import assert from "node:assert/strict";
import { it } from "node:test";
import { createAtmosphereLayer } from "./schema.js";
import { isWidgetConfig } from "./validation.js";

it("rejects malformed frame and layer geometry before rendering", () => {
  const layer = createAtmosphereLayer("snow");
  const widget = { id: "id", type: "canvas", layers: [layer] };
  assert.ok(isWidgetConfig(widget));
  for (const patch of [
    { pads: [0, 1] },
    { referenceSize: { w: 0, h: 10 } },
    { layers: [{ ...layer, clipPath: [[0, NaN]] }] },
    { layers: [{ ...layer, density: "many" }] },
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
