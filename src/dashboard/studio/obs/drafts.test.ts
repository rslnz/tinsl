import assert from "node:assert/strict";
import { it } from "node:test";
import { DECORATION_VERSION } from "../../../shared/decoration-format.js";
import { type Project, place, screen, styleFor } from "../../../shared/scene/scene.js";
import { appendProject } from "../../obs/archive-record.js";
import {
  discardChanges,
  loadDocument,
  loadOutputs,
  resumeDraft,
  savedDraft,
  writableDraftKey,
} from "./drafts.js";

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
const saved = { id: lights.id, scene: 0, keys: ["a"], clean: [], removed: [], project: original };

it("refreshes clean scenes by key after closing the editor and reordering OBS scenes", () => {
  const result = resumeDraft({ ...saved, clean: ["a"] }, list);

  assert.equal(result.scene, 1);
  assert.equal(result.project.items[0]?.offset, 20);
  assert.equal(result.project.items[0]?.scene, 1);
});

it("migrates the local draft before reconciling it with OBS", () => {
  const camera = { ...lights, target: { ...screen, id: "camera" }, contain: false, offset: -5 };
  const draft = { ...saved, project: { ...original, items: [camera], schemaVersion: 1 } };
  const doc = resumeDraft(draft, { ...list, scenes: [scene], published: new Map() });
  const item = doc.project.items[0];
  assert.ok(item && !("contain" in item));
  assert.equal(item.offset, -5);
  assert.equal(doc.project.schemaVersion, DECORATION_VERSION);
});

it("keeps unapplied deletions on reopen while loading new OBS scenes", () => {
  const draft = savedDraft({ id: "", scene: 0, project: { items: [], styles: {} } }, [scene], {
    0: { project: original, hidden: false },
  });
  assert.deepEqual(draft.removed, [lights.id]);
  const added = { ...original, items: [{ ...lights, id: "added" }] };
  const published = new Map([...list.published, [other.key, added] as const]);

  assert.deepEqual(resumeDraft(draft, { ...list, published }).project.items, added.items);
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

it("keeps an unavailable scene's linked style when a visible draft is discarded", () => {
  const missing = { ...lights, scene: -1, id: "other", missingScene: "offline" };
  const style = styleFor("lights");
  style.effect.size = 50;
  const draft = { items: [lights, missing], styles: { lights: style } };
  const result = discardChanges(draft, { 0: { project: original, hidden: false } }, [0]);
  const retained = result.items.find((item) => item.missingScene === "offline");
  assert.ok(retained);
  assert.equal(result.styles[retained.style]?.effect.size, 50);
  const restored = result.items.find((p) => p.scene === 0);
  assert.ok(restored);
  assert.equal(restored.style, lights.style);
  assert.equal(result.styles[restored.style]?.effect.size, 24);
});

it("retains empty contours when restoring the archive for their layer", () => {
  const shape = { ...lights, id: "shape", style: "", contour: "shape" };
  const draft = { ...saved, clean: ["a"], project: { ...original, items: [lights, shape] } };
  const result = resumeDraft(draft, list);
  assert.deepEqual(
    result.project.items.map((p) => [p.id, p.scene, p.offset]),
    [
      ["shape", 1, lights.offset],
      [lights.id, 1, 20],
    ],
  );
});

it("restores a newly readable layer alongside an edit without reviving a pending deletion", () => {
  const area = { ...screen, id: "area", uid: "hidden" };
  const late = { ...lights, id: "late", target: area };
  const deleted = { ...lights, id: "deleted", target: { ...area, uid: "deleted" } };
  const known = { ...original, items: [lights, deleted] };
  const complete = { ...known, items: [lights, deleted, late] };
  const draft = savedDraft({ scene: 0, id: lights.id, project: updated }, [scene], {
    0: { project: known, hidden: false },
  });
  const resumed = resumeDraft(draft, {
    ...list,
    scenes: [scene],
    published: new Map([[scene.key, complete]]),
  });
  const byId = new Map(resumed.project.items.map((p) => [p.id, p.offset]));
  assert.equal(byId.size, 2);
  assert.equal(byId.get(lights.id), 20);
  assert.ok(byId.has(late.id));
  assert.ok(!byId.has(deleted.id));
});

it("never overwrites an unreadable draft and reopens its working copy", () => {
  const records = new Map<string, unknown>([["studio", { ...saved, project: null }]]);
  const open = () => writableDraftKey("studio", (key) => records.get(key));
  const working = open();
  assert.notEqual(working, "studio");
  records.set(working, saved);
  assert.equal(open(), working);
});

it("saves the format version and leaves newer drafts under their original key", () => {
  const draft = savedDraft({ scene: 0, id: lights.id, project: original }, [scene], {});
  assert.equal(draft.project.schemaVersion, DECORATION_VERSION);
  const future = { ...draft, project: { ...draft.project, schemaVersion: DECORATION_VERSION + 1 } };
  assert.equal(
    writableDraftKey("draft", (key) => (key === "draft" ? future : undefined)),
    "draft:1",
  );
});

it("restores published visibility flags when discarding scene changes", () => {
  const published = { ...original, hiddenSources: ["0:screen"] };
  const draft = {
    items: [lights, { ...lights, id: "other", scene: 1 }],
    styles: original.styles,
    hiddenScenes: [0, 1],
    hiddenSources: ["1:screen"],
  };

  const result = discardChanges(draft, { 0: { project: published, hidden: false } }, [0]);
  assert.deepEqual(result.hiddenScenes, [1]);
  assert.deepEqual(result.hiddenSources, ["1:screen", "0:screen"]);
});

it("keeps draft and project extensions while refreshing published scenes and visibility", () => {
  const data = {
    ...saved,
    layout: undefined,
    audio: false,
    clean: ["a"],
    project: { ...original, future: "local" },
  };
  const remote = { ...updated, future: "other", hiddenScenes: [0] };

  const doc = resumeDraft(data, { ...list, published: new Map([["a", remote]]) });
  const result = savedDraft(doc, list.scenes, {});

  assert.ok("audio" in result && result.audio === false);
  assert.ok(!("layout" in doc));
  assert.ok("future" in result.project && result.project.future === "local");
  assert.deepEqual(result.keys, ["b", "a"]);
  assert.deepEqual(result.project.hiddenScenes, [1]);
  assert.equal(result.project.items[0]?.offset, 20);
});

it("loads the whole published scene when a restored point is outside the source", () => {
  const merged: Project = { items: [], styles: {} };
  const point = {
    ...place("lighting", 0, screen, "point"),
    contour: "point",
    pixelCanvas: { width: 1920, height: 1080 },
    pointShape: { x: -5, y: 101 },
  };
  appendProject(merged, {
    schemaVersion: 2,
    items: [point],
    styles: { point: styleFor("lighting") },
  });
  appendProject(merged, original);

  const catalog = { ...list, scenes: [scene], published: new Map([[scene.key, merged]]) };
  const outputs = loadOutputs(catalog, { restored: (_, output) => output });
  assert.deepEqual(outputs[0]?.project.items, [point, lights]);

  const doc = loadDocument("new", { id: "", scene: 0, project: original }, catalog);
  assert.equal(doc.project.schemaVersion, DECORATION_VERSION);
  assert.deepEqual(doc.project.items[0]?.pointShape, point.pointShape);
});
