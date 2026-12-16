import assert from "node:assert/strict";
import { it } from "node:test";
import type { DecorEffect } from "../shared/widget/schema.js";
import { isWidgetAnimated } from "./draw-widget.js";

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
