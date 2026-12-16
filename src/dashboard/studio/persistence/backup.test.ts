import assert from "node:assert/strict";
import { it } from "node:test";
import { blank, place, type Source, screen, styleFor } from "../../../shared/scene/scene.js";
import { initialLayout } from "../../../shared/widget/layout.js";
import { destinations, parseBackup, restoreBackup } from "./backup.js";

const target: Source = { id: "old", name: "Cam", input: "Cam", z: 0, box: [0, 0, 180, 120] };
const item = place("lights", 0, target, "lights");
const backup = {
  version: 1 as const,
  scenes: [{ key: "old", name: "Talk" }],
  project: { items: [item], styles: { lights: styleFor("lights") } },
  images: {},
};
const scene = { key: "new", name: "Talk", sources: [{ ...target, id: "new" }] };

it("rejects incompatible backups and dangling scene references", () => {
  assert.throws(() => parseBackup({ ...backup, version: 2 }));
  assert.throws(() => parseBackup({ ...backup, scenes: [] }));
});

it("relinks a unique source by name across collections", async () => {
  const keys = destinations(backup, [scene]);
  const project = await restoreBackup(backup, [scene], keys);
  assert.equal(project.items[0]?.target.id, "new");
});

it("leaves ambiguous targets suspended", async () => {
  const other = { ...scene, sources: [...scene.sources, { ...target, id: "another" }] };
  const project = await restoreBackup(backup, [other], ["new"]);
  assert.equal(project.items[0]?.suspended, true);
});

it("accepts backups containing widgets and rejects malformed widget entries", () => {
  const widgetItem = place("lights", blank, screen, "w1");
  const widget = {
    name: "Widget 1",
    created: 1000,
    document: {
      scene: blank,
      id: "w1",
      layout: initialLayout({ width: 1920, height: 1080 }),
      project: { items: [widgetItem], styles: { w1: styleFor("lights") } },
    },
  };

  const parsed = parseBackup({
    version: 1,
    scenes: [],
    project: { items: [], styles: {} },
    widgets: [widget],
    images: {},
  });
  assert.equal(parsed.widgets?.length, 1);

  assert.throws(() =>
    parseBackup({
      version: 1,
      scenes: [],
      project: { items: [], styles: {} },
      widgets: [{ name: "" }],
      images: {},
    }),
  );
});
