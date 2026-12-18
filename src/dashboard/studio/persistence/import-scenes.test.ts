import assert from "node:assert/strict";
import { it } from "node:test";
import { place, screen, styleFor } from "../../../shared/scene/scene.js";
import { hasDraft, planScenes, selectImport } from "./import-scenes.js";
import { empty, snapshot } from "./storage.js";

const scenes = [
  { key: "a", name: "Talk", sources: [] },
  { key: "b", name: "Game", sources: [] },
];
const light = place("lights", 0, screen, "l");
const other = { ...light, scene: 1, id: "other" };
const published = { items: [light, other], styles: { l: styleFor("lights") } };
const local = { items: [{ ...light, hidden: true }, other], styles: { l: styleFor("lights") } };
const outputs = {
  0: { project: snapshot(published, 0), hidden: false },
  1: { project: snapshot(published, 1), hidden: true },
};
const incoming = { items: [place("snow", 0, screen, "snow")], styles: { snow: styleFor("snow") } };
const choice = { key: "a", sources: new Map<string, string>() };

const second = { ...choice, key: "b" };
const both = { ...incoming, items: [...incoming.items, place("snow", 1, screen, "snow2", "snow")] };
it("skips only conflicting destinations and remaps the remaining decorations", () => {
  const widgets = [
    { name: "Example", created: 0, document: { scene: -2, id: "", project: empty } },
  ];
  const data = { scenes, project: both, widgets };
  const result = selectImport(data, [second, choice], new Set(["b"]), "skip", false);
  assert.deepEqual(result.choices, [choice]);
  assert.deepEqual(result.selected.project.items, [{ ...both.items[1], scene: 0 }]);
  assert.deepEqual(result.selected.widgets, widgets);
});

it("does not publish if a destination gained a draft after selection", () => {
  assert.throws(
    () => planScenes(local, scenes, outputs, incoming, [choice], "skip"),
    /Drafts changed/,
  );
});

it("applies both linked drafts and the imported decorations together", () => {
  const result = planScenes(local, scenes, outputs, both, [second, choice], "apply");
  assert.deepEqual([...result.pending], [1, 0]);
  assert.equal(result.next[0]?.project.items[0]?.hidden, true);
  for (const i of [0, 1]) {
    assert.equal(result.next[i]?.project.styles.l, local.styles.l);
    assert.equal(result.next[i]?.project.items.length, 2);
    assert.ok(!hasDraft(result.project, i, result.next));
  }
});

it("discards all affected drafts while retaining published decorations", () => {
  const result = planScenes(local, scenes, outputs, both, [choice, second], "discard");
  for (const i of [0, 1]) {
    assert.equal(result.next[i]?.project.styles.l, published.styles.l);
    assert.equal(result.next[i]?.project.items[0], published.items[i]);
    assert.equal(result.next[i]?.project.items.length, 2);
    assert.ok(!hasDraft(result.project, i, result.next));
  }
});

it("discards a linked draft without changing an unselected scene", () => {
  const { project, next, pending } = planScenes(
    local,
    scenes,
    outputs,
    incoming,
    [choice],
    "discard",
  );
  assert.deepEqual([...pending], [0]);
  assert.equal(next[1], outputs[1]);
  assert.deepEqual(snapshot(project, 1), snapshot(local, 1));
  assert.equal(hasDraft(project, 0, next), false);
  assert.equal(hasDraft(project, 1, next), true);
});

it("resolves a pending deletion using the chosen version", () => {
  const keep = planScenes(empty, scenes, outputs, incoming, [choice], "apply");
  const revert = planScenes(empty, scenes, outputs, incoming, [choice], "discard");
  assert.equal(keep.next[0]?.project.items.length, 1);
  assert.equal(revert.next[0]?.project.items.length, 2);
  assert.equal(hasDraft(revert.project, 0, revert.next), false);
});

it("discards an unpublished addition without reintroducing it on the next edit", () => {
  const { project, next } = planScenes(local, scenes, {}, incoming, [choice], "discard");
  const edited = snapshot(project, 0);
  assert.equal(edited.items.length, 1);
  assert.equal(edited.items[0]?.id, next[0]?.project.items[0]?.id);
  assert.ok(!edited.styles.l);
});

it("keeps visibility and needs no decision for a clean scene", () => {
  const { project, next } = planScenes(published, scenes, outputs, incoming, [second], "skip");
  assert.equal(next[1]?.hidden, true);
  assert.equal(hasDraft(project, 1, next), false);
  assert.equal(next[0], outputs[0]);
});
