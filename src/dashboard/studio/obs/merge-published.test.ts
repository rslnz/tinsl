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

it("prevents a newly published style from overwriting the same key in a local draft", () => {
  const other = { ...original, id: "other", scene: 1, offset: 95 };
  const local = { ...doc, project: { ...project, items: [original, other] } };
  const nextStyle = styleFor("lights");
  nextStyle.effect.size = 55;
  const incoming = new Map([[scene.key, { ...project, styles: { lights: nextStyle } }]]);
  const result = mergePublished(local, [scene, { key: "draft" }], previous, {
    ...list,
    published: incoming,
  }).project;
  const first = result.items.find((p) => p.scene === 0);
  const draft = result.items.find((p) => p.scene === 1);
  assert.ok(first && draft);
  assert.equal(result.styles[first.style]?.effect.size, 55);
  assert.equal(result.styles[draft.style]?.effect.size, 24);
});

it("adopts a recovered OBS layer during a local edit of a different layer", () => {
  const local = { ...doc, project: { ...project, items: [incoming] } };
  const restored = { ...original, id: "restored", target: { ...screen, id: "area", uid: "b" } };
  const published = new Map([[scene.key, { ...project, items: [original, restored] }]]);
  const result = mergePublished(local, [scene], previous, { ...list, published });
  assert.deepEqual(result.project.items, [incoming, restored]);
});

it("detects hiddenScenes changes in sameProject and preserves unaffected scene visibility in mergePublished", () => {
  const hidden = { ...project, hiddenScenes: [0] };
  assert.equal(sameProject(project, hidden), false);

  const other = { ...original, id: "other", scene: 1 };
  const local = {
    ...doc,
    project: { ...project, items: [original, other], hiddenScenes: [1], hiddenSources: ["1:cam"] },
  };
  const published = new Map([[scene.key, hidden]]);

  const result = mergePublished(local, [scene, { key: "other" }], previous, {
    ...list,
    published,
  });

  assert.deepEqual(result.project.hiddenScenes, [1, 0]);
  assert.deepEqual(result.project.hiddenSources, ["1:cam"]);
});

it("preserves hiddenScenes on unpublished hidden overlays without mutating item.hidden", () => {
  const hiddenLocal = { ...project, hiddenScenes: [0] };
  const prev = new Map([[scene.key, hiddenLocal]]);
  const emptyPublished = {
    ...list,
    published: new Map([[scene.key, { items: [], styles: {} }]]),
    complete: new Set([scene.key]),
  };

  const next = mergePublished({ ...doc, project: hiddenLocal }, [scene], prev, emptyPublished);
  assert.deepEqual(next.project.hiddenScenes, [0]);
  assert.equal(next.project.items.length, 1);
  assert.equal(next.project.items[0]?.hidden, undefined);
});

it("treats hiddenScenes and hiddenSources order as irrelevant in sameProject", () => {
  const first = { ...project, hiddenScenes: [1, 0], hiddenSources: ["0:b", "0:a"] };
  const reordered = { ...project, hiddenScenes: [0, 1], hiddenSources: ["0:a", "0:b"] };
  assert.equal(sameProject(first, reordered), true);
});

it("marks recovered layers from a hidden scene as item-hidden without hiding visible local drafts", () => {
  const local = { ...doc, project: { ...project, items: [incoming] } };
  const restored = { ...original, id: "restored", target: { ...screen, id: "area", uid: "b" } };
  const published = new Map([
    [scene.key, { ...project, items: [original, restored], hiddenScenes: [0] }],
  ]);

  const result = mergePublished(local, [scene], previous, { ...list, published });
  assert.equal(result.project.hiddenScenes, undefined);
  assert.equal(result.project.items.find((p) => p.id === original.id)?.hidden, undefined);
  assert.equal(result.project.items.find((p) => p.id === "restored")?.hidden, true);
});

it("a recovered layer cannot undo a local show for the same source", () => {
  const target = { ...screen, id: "camera", z: 2 };
  const upper = { ...original, target, level: 3 };
  const lower = { ...upper, id: "other", level: 1 };
  const local = { ...project, items: [upper] };
  const hidden = { ...local, hiddenSources: ["0:camera"] };

  const next = mergePublished({ ...doc, project: local }, [scene], new Map([[scene.key, hidden]]), {
    ...list,
    published: new Map([[scene.key, { ...hidden, items: [upper, lower] }]]),
  });

  assert.equal(next.project.hiddenSources, undefined);
  assert.equal(next.project.items.find((i) => i.id === upper.id)?.hidden, undefined);
  assert.equal(next.project.items.find((i) => i.id === lower.id)?.hidden, true);
});
