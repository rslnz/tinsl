import assert from "node:assert/strict";
import { it } from "node:test";
import { place, screen, styleFor } from "../../../shared/scene/scene.js";
import { applyImportedScenes, selectImport } from "./import-scenes.js";
import { sceneSnapshots } from "./storage.js";

const scenes = [
  { key: "a", name: "Talk", sources: [] },
  { key: "b", name: "Game", sources: [] },
];
const light = place("lights", 0, screen, "l");
const other = { ...light, scene: 1, id: "other" };
const local = {
  items: [light, other],
  styles: { l: styleFor("lights") },
  hiddenScenes: [0, 1],
  hiddenSources: ["0:screen", "1:screen"],
};
const incoming = {
  items: [place("snow", 0, screen, "snow")],
  styles: { snow: styleFor("snow") },
};
const choiceA = { key: "a", sources: new Map<string, string>() };
const choiceB = { key: "b", sources: new Map<string, string>() };
const both = {
  ...incoming,
  items: [...incoming.items, place("snow", 1, screen, "snow2", "snow")],
};

it("drops skipped scenes and remaps remaining scene indices", () => {
  const data = { scenes, project: both };
  const result = selectImport(data, [{ key: "", sources: new Map() }, choiceA]);
  assert.deepEqual(result.choices, [choiceA]);
  assert.deepEqual(result.selected.project.items, [{ ...both.items[1], scene: 0 }]);
});

it("replaces only targeted scenes and preserves untouched scenes and visibility", () => {
  const project = applyImportedScenes(local, scenes, incoming, [choiceA], "replace");
  const [first, second] = sceneSnapshots(project, 2);
  assert.equal(first?.items.length, 1);
  assert.equal(first?.styles[first.items[0]?.style ?? ""]?.kind, "snow");
  assert.equal(second?.items.length, 1);
  assert.equal(second?.items[0]?.id, "other");
  assert.deepEqual(project.hiddenScenes, [1]);
  assert.deepEqual(project.hiddenSources, ["1:screen"]);
});

it("adds imported decorations onto existing ones in add mode", () => {
  const project = applyImportedScenes(local, scenes, incoming, [choiceA], "add");
  assert.equal(sceneSnapshots(project, 2)[0]?.items.length, 2);
  assert.deepEqual(project.hiddenScenes, [0, 1]);
  assert.deepEqual(project.hiddenSources, ["0:screen", "1:screen"]);
});

it("rejects duplicate destination scenes", () => {
  assert.throws(
    () => applyImportedScenes(local, scenes, both, [choiceB, choiceB], "replace"),
    /different destination/,
  );
});

it("preserves incoming visibility flags on replace and isolates them on add", () => {
  const visibleLocal = { items: [light], styles: { l: styleFor("lights") } };
  const hiddenIncoming = { ...incoming, hiddenScenes: [0], hiddenSources: ["0:screen"] };

  const replaced = applyImportedScenes(visibleLocal, scenes, hiddenIncoming, [choiceA], "replace");
  assert.deepEqual(replaced.hiddenScenes, [0]);
  assert.deepEqual(replaced.hiddenSources, ["0:screen"]);

  const added = applyImportedScenes(visibleLocal, scenes, hiddenIncoming, [choiceA], "add");
  assert.equal(added.hiddenScenes, undefined);
  assert.equal(added.hiddenSources, undefined);
  assert.equal(added.items[0]?.hidden, undefined);
  assert.equal(added.items[1]?.hidden, true);
});

it("keeps visibility per decoration when two old sources map to one camera", () => {
  const source = { ...screen, id: "new", input: "Camera" };
  const scene = { ...scenes[0], name: "Target", key: "a", sources: [source] };
  const data = {
    items: ["cam-a", "cam-b"].map((id) => place("lights", 0, { ...source, id }, id, "l")),
    styles: local.styles,
    hiddenSources: ["0:cam-a"],
  };

  const mapped = applyImportedScenes(
    { items: [], styles: {} },
    [scene],
    data,
    [choiceA],
    "replace",
  );

  assert.equal(mapped.hiddenSources, undefined);
  assert.deepEqual(
    mapped.items.map((item) => !!item.hidden),
    [true, false],
  );
});

it("keeps the local project extension on a mixed import and restores it on an empty destination", () => {
  const file = { ...incoming, settings: "incoming" };
  const base = { ...local, settings: "local" };

  const mixed = applyImportedScenes(base, scenes, file, [choiceA], "replace");
  assert.ok("settings" in mixed && mixed.settings === "local");

  const restored = applyImportedScenes(
    { schemaVersion: 2, items: [], styles: {} },
    scenes,
    file,
    [choiceA],
    "replace",
  );

  assert.ok("settings" in restored && restored.settings === "incoming");
});
