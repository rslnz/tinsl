import assert from "node:assert/strict";
import { it } from "node:test";
import type { DecorEffect } from "../shared/widget/schema.js";
import { isWidgetAnimated } from "./draw-widget.js";
import { EffectCache } from "./effect-cache.js";

it("keeps a static garland active when a single segment blinks", () => {
  const effect: DecorEffect = {
    id: "lights",
    type: "garland",
    blinkMode: "off",
    segmentOverrides: { 0: { blinkMode: "wave" } },
  };

  assert.ok(
    isWidgetAnimated({
      id: "canvas",
      type: "canvas",
      layers: [{ id: "track", kind: "path", effects: [effect] }],
    }),
  );
});

it("preserves position across rate changes and time spent with motion off", () => {
  const cache = new EffectCache();
  assert.equal(cache.cycles("a", 10, 2), 20);
  assert.equal(cache.cycles("a", 11, 4), 22);
  assert.equal(cache.cycles("a", 12, 0), 26);
  assert.equal(cache.cycles("a", 17, 4), 26);
  assert.equal(cache.cycles("a", 18, 4), 30);
});
