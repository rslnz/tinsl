import assert from "node:assert/strict";
import { it } from "node:test";
import { readEditorProject, selectedWidget } from "./editor-project.ts";

const decor = { id: "decor", type: "decor", tracks: [], pads: [0, 0, 0, 0] };
const snow = { id: "snow", type: "snow", assets: ["image-1"] };

it("migrates the old tabs to separate canvases while preserving IDs, assets, and selection", () => {
  const project = readEditorProject({
    activeTab: "snow",
    size: { w: 1280, h: 720 },
    allowOverflow: true,
    widgets: { decor, snow },
  });

  assert.deepEqual(
    project.widgets.map(({ id, config }) => [id, config]),
    [
      ["decor", { id: "decor", type: "canvas", layers: [] }],
      ["snow", { id: "snow", type: "canvas", layers: [snow] }],
    ],
  );
  assert.equal(project.activeWidgetId, "snow");
  assert.deepEqual(
    project.widgets.map(({ size }) => size),
    [
      { w: 1280, h: 720 },
      { w: 1280, h: 720 },
    ],
  );
  assert(project.widgets.every(({ allowOverflow }) => allowOverflow));
  assert.deepEqual(readEditorProject(JSON.parse(JSON.stringify(project))), project);
});

it("selects the correct instance by its saved ID", () => {
  const secondDecor = { id: "zone-b", name: "Zone B", config: { ...decor, id: "zone-b" } };
  const project = readEditorProject({
    activeWidgetId: "zone-b",
    size: { w: 1920, h: 1080 },
    widgets: [
      { id: "decor", name: "Decor", config: decor },
      secondDecor,
      { id: "snow", name: "Atmosphere", config: snow },
    ],
  });

  assert.equal(selectedWidget(project).id, secondDecor.id);
});

it("rejects duplicate instance IDs", () => {
  const project = readEditorProject({
    activeWidgetId: "same",
    size: { w: 1920, h: 1080 },
    widgets: [
      { id: "same", name: "Decor", config: decor },
      { id: "same", name: "Atmosphere", config: snow },
    ],
  });

  assert.equal(project, null);
});

it("loads a one-widget project with its own dimensions and overflow setting", () => {
  const widget = {
    id: "zone",
    name: "Zone",
    config: { id: "zone", type: "canvas", layers: [] },
    size: { w: 640, h: 480 },
    allowOverflow: true,
  };
  const project = { activeWidgetId: "zone", widgets: [widget] };

  assert.deepEqual(readEditorProject(project), project);
});
