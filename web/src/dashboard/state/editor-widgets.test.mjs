import assert from "node:assert/strict";
import { it } from "node:test";
import { createDefaultAppState } from "@tinsl/shared";
import { editWidgetList, updateWidget } from "./editor-widgets.ts";
import { appendWidgetAssets } from "./widget-assets.ts";

it("adds and selects a new empty widget with a distinct default name", () => {
  const app = createDefaultAppState("decor", "snow");
  const next = editWidgetList(app, { type: "addWidget", id: "side", kind: "decor" });

  assert.equal(next.activeWidgetId, "side");
  assert.equal(next.widgets[2].name, "Decor 2");
  assert.deepEqual(next.widgets[2].config.tracks, []);
});

it("duplicates configuration and dimensions with a fresh widget ID", () => {
  const app = createDefaultAppState("decor", "snow");
  const original = updateWidget(app, "snow", (widget) => ({
    ...widget,
    size: { w: 640, h: 480 },
    config: { ...widget.config, assets: ["img-source"] },
  }));
  const next = editWidgetList(original, { type: "duplicateWidget", id: "clone", sourceId: "snow" });
  const clone = next.widgets[2];
  assert.equal(next.activeWidgetId, "clone");
  assert.equal(clone.config.id, "clone");
  assert.equal(clone.name, "Atmosphere copy");
  assert.deepEqual(clone.size, { w: 640, h: 480 });
  assert.deepEqual(clone.config.assets, ["img-source"]);
  assert.notEqual(clone.config.assets, original.widgets[1].config.assets);
});

it("renames a widget while preserving its ID and config", () => {
  const app = createDefaultAppState("decor", "snow");
  const renamed = editWidgetList(app, { type: "renameWidget", id: "decor", name: "  Left edge  " });

  assert.equal(renamed.widgets[0].name, "Left edge");
  assert.equal(renamed.widgets[0].config, app.widgets[0].config);
  assert.equal(renamed.activeWidgetId, "decor");
  assert.equal(
    editWidgetList(renamed, { type: "renameWidget", id: "snow", name: "left edge" }),
    renamed,
  );
});

it("selects the neighboring widget even when a matching type is farther away", () => {
  const app = createDefaultAppState("decor", "snow");
  const withExtra = editWidgetList(app, { type: "addWidget", id: "extra", kind: "decor" });
  const next = editWidgetList(
    { ...withExtra, activeWidgetId: "decor" },
    {
      type: "deleteWidget",
      id: "decor",
    },
  );

  assert.equal(next.activeWidgetId, "snow");
});

it("keeps one widget in the project", () => {
  const app = createDefaultAppState("decor", "snow");
  const next = editWidgetList(app, { type: "deleteWidget", id: "decor" });

  assert.equal(next.activeWidgetId, "snow");
  assert.deepEqual(
    next.widgets.map(({ id }) => id),
    ["snow"],
  );
  assert.equal(editWidgetList(next, { type: "deleteWidget", id: "snow" }), next);
});

it("appends uploaded assets to their original widget after switching widgets", () => {
  const app = createDefaultAppState("decor", "snow");
  const next = updateWidget(app, "snow", (widget) => appendWidgetAssets(widget, ["image"]));

  assert.equal(next.activeWidgetId, "decor");
  assert.equal(next.widgets[0], app.widgets[0]);
  assert.deepEqual(next.widgets[1].config.assets, ["image"]);
});
