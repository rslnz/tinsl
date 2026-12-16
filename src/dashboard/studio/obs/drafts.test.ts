import assert from "node:assert/strict";
import { it } from "node:test";
import { place, screen, styleFor } from "../../../shared/scene/scene.js";
import { discardChanges } from "./drafts.js";

const lights = place("lights", 0, screen, "lights");
const original = { items: [lights], styles: { lights: styleFor("lights") } };

it("restores published decorations and drops additions to unpublished scenes", () => {
  const snow = place("snow", 1, screen, "snow");
  const draft = { items: [snow], styles: { snow: styleFor("snow") } };
  const outputs = { 0: { project: original, hidden: true } };

  assert.deepEqual(discardChanges(draft, outputs, [0, 1]), original);
  assert.deepEqual(draft.items, [snow]);
});

it("preserves drafts for unavailable scenes when discarding edits", () => {
  const missing = { ...place("snow", -1, screen, "snow"), missingScene: "offline" };
  const snow = styleFor("snow");
  const draft = {
    items: [{ ...lights, offset: 1 }, missing],
    styles: { snow, lights: styleFor("lights") },
  };

  const result = discardChanges(draft, { 0: { project: original, hidden: false } }, [0]);

  assert.deepEqual(result.items, [missing, lights]);
  assert.equal(result.styles.snow, snow);
  assert.equal(result.styles.lights, original.styles.lights);
});
