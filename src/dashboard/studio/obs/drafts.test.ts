import assert from "node:assert/strict";
import { it } from "node:test";
import { place, screen, styleFor } from "../../../shared/scene/scene.js";
import { discardChanges, resumeDraft } from "./drafts.js";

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

const scene = { name: "Game", key: "a", sources: [] };
const other = { name: "Break", key: "b", sources: [] };
const updated = { ...original, items: [{ ...lights, offset: 20 }] };
const list = {
  scope: "test",
  scenes: [other, scene],
  program: 0,
  published: new Map([[scene.key, updated]]),
};
const saved = { id: lights.id, scene: 0, keys: ["a"], project: original };

it("refreshes clean scenes by key after closing the editor and reordering OBS scenes", () => {
  const result = resumeDraft({ ...saved, clean: ["a"] }, list);

  assert.equal(result.scene, 1);
  assert.equal(result.project.items[0]?.offset, 20);
  assert.equal(result.project.items[0]?.scene, 1);
});

it("keeps unapplied deletions on reopen while loading new OBS scenes", () => {
  const draft = { ...saved, clean: [], project: { items: [], styles: {} } };
  const added = { ...original, items: [{ ...lights, id: "added" }] };
  const published = new Map([...list.published, [other.key, added] as const]);

  assert.deepEqual(resumeDraft(draft, { ...list, published }).project.items, added.items);
});

it("keeps an older draft if its last publication cannot be verified", () => {
  assert.equal(resumeDraft(saved, list).project.items[0]?.offset, lights.offset);
});

it("restores a missing scene without duplicating its archived decorations", () => {
  const missing = { ...lights, scene: -1, missingScene: "a", offset: 7 };
  const draft = { ...saved, keys: ["b"], clean: ["b"], project: { ...original, items: [missing] } };
  const result = resumeDraft(draft, list);

  assert.deepEqual(
    result.project.items.map((item) => [item.scene, item.offset]),
    [[1, 7]],
  );
});
