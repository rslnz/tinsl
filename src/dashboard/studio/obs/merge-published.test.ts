import assert from "node:assert/strict";
import { it } from "node:test";
import { place, screen, styleFor } from "../../../shared/scene/scene.js";
import { mergePublished, sameProject } from "./merge-published.js";

const scene = { key: "game", name: "Game", sources: [] };
const original = place("lights", 0, screen, "lights");
const project = { items: [original], styles: { lights: styleFor("lights") } };
const previous = new Map([[scene.key, project]]);
const incoming = { ...original, offset: 30 };
const published = new Map([[scene.key, { ...project, items: [incoming] }]]);
const list = { scenes: [scene], program: 0, scope: "obs", published };
const doc = { scene: 0, id: original.id, project };

it("adopts another editor's published changes in a clean scene", () => {
  const next = mergePublished(doc, [scene], previous, list);
  assert.equal(next.project.items[0]?.offset, 30);
  assert.equal(next.id, original.id);
});

it("preserves unpublished edits when another client publishes", () => {
  const draft = { ...doc, project: { ...project, items: [{ ...original, offset: 40 }] } };
  assert.equal(mergePublished(draft, [scene], previous, list).project.items[0]?.offset, 40);
});

it("ignores OBS source enumeration order but preserves the order of effects", () => {
  const area = { ...original, id: "area", target: { ...screen, id: "area", uid: "local" } };
  const second = { ...original, id: "second" };
  const baseline = { ...project, items: [original, area, second] };

  assert.ok(sameProject(baseline, { ...project, items: [area, original, second] }));
  assert.ok(!sameProject(baseline, { ...project, items: [area, second, original] }));
});

it("replaces a published batch while keeping sources absent from the archive", () => {
  const removed = { ...original, id: "removed" };
  const area = { ...original, id: "area", target: { ...screen, id: "area", uid: "local" } };
  const base = { ...project, items: [original, removed, area] };
  const old = new Map([[scene.key, base]]);

  const next = mergePublished({ ...doc, project: base }, [scene], old, list);

  assert.deepEqual(next.project.items, [area, incoming]);
});

it("hides overlays removed in OBS instead of deleting them from the editor", () => {
  const removedList = {
    ...list,
    published: new Map([[scene.key, { items: [], styles: {} }]]),
    complete: new Set([scene.key]),
  };

  const next = mergePublished(doc, [scene], previous, removedList);

  assert.equal(next.project.items.length, 1);
  assert.equal(next.project.items[0]?.hidden, true);
  assert.equal(next.id, original.id);
});

it("detects when a decoration is replaced by an empty shape placeholder", () => {
  const placeholder = { ...original, style: "", contour: "c1" };
  const emptyShapeProject = { items: [placeholder], styles: {} };

  assert.equal(sameProject(emptyShapeProject, project), false);
  assert.equal(sameProject(project, emptyShapeProject), false);
  assert.equal(sameProject(emptyShapeProject, { items: [], styles: {} }), true);
});

it("keeps a locally edited decoration visible when another editor removes its output", () => {
  const draft = { ...doc, project: { ...project, items: [incoming] } };
  const removed = {
    ...list,
    published: new Map([[scene.key, { items: [], styles: {} }]]),
    complete: new Set([scene.key]),
  };

  assert.deepEqual(mergePublished(draft, [scene], previous, removed).project.items, [incoming]);
});
