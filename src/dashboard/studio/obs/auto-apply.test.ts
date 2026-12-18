import assert from "node:assert/strict";
import { it } from "node:test";
import { place, screen, styleFor } from "../../../shared/scene/scene.js";
import { editedScenes } from "./auto-apply.js";

const scenes = [
  { key: "a", name: "Game", sources: [] },
  { key: "b", name: "Talk", sources: [] },
];
const a = place("lights", 0, screen, "one", "shared");
const b = place("lights", 1, screen, "two", "shared");
const styles = { shared: styleFor("lights") };

it("queues only the destination when a linked decoration is copied", () => {
  const before = { items: [a], styles };
  const after = { items: [a, b], styles };

  assert.deepEqual(editedScenes(before, after, scenes), ["b"]);
});

it("queues every linked scene when the shared style changes", () => {
  const before = { items: [a, b], styles };
  const shared = { ...styles.shared, effect: { ...styles.shared.effect, size: 51 } };

  assert.deepEqual(editedScenes(before, { ...before, styles: { shared } }, scenes), ["a", "b"]);
});

it("includes a scene after its last decoration is removed", () => {
  const before = { items: [a, b], styles };
  const after = { items: [b], styles };

  assert.deepEqual(editedScenes(before, after, scenes), ["a"]);
});

it("ignores unchanged content when rebuilding a project", () => {
  const before = { items: [a, b], styles };
  assert.deepEqual(editedScenes(before, structuredClone(before), scenes), []);
});

it("distinguishes a reorder from changes to a missing scene", () => {
  const second = { ...a, id: "second" };
  const missing = { ...a, id: "missing", scene: -1, missingScene: "away" };
  const before = { items: [a, missing, b, second], styles };
  const after = { items: [second, b, a], styles };

  assert.deepEqual(editedScenes(before, after, scenes), ["a"]);
  assert.deepEqual(editedScenes(after, before, []), []);
});
