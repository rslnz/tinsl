import assert from "node:assert/strict";
import { it } from "node:test";
import {
  createAtmosphereLayer,
  createDefaultAppState,
  createEditorWidget,
} from "../../shared/index.js";
import { editorReducer, loadInitialStoreState } from "./editor-store.ts";

const select = (id) => ({ type: "selectWidget", id });
const size = (w, record) => ({ type: "setSize", size: { w, h: 1080 }, record });
const undo = { type: "undo" };
const redo = { type: "redo" };

function initialState() {
  const app = createDefaultAppState("decor");
  const second = createEditorWidget("snow");
  second.config.layers.push(createAtmosphereLayer("atmo"));
  app.widgets.push(second);
  return { ...loadInitialStoreState(), app };
}

function edit(state, ...actions) {
  return actions.reduce(editorReducer, state);
}

function dimensions(state) {
  return state.app.widgets.map(({ size }) => size.w);
}

it("undoes and redoes only the selected widget after interleaved edits", () => {
  const changed = edit(
    initialState(),
    size(1200),
    select("snow"),
    size(800),
    select("decor"),
    undo,
  );
  assert.equal(changed.app.activeWidgetId, "decor");
  assert.deepEqual(dimensions(changed), [1920, 800]);

  const next = edit(changed, select("snow"), undo, select("decor"), redo);
  assert.equal(next.app.activeWidgetId, "decor");
  assert.deepEqual(dimensions(next), [1200, 1920]);
});

it("records a scrub as a single undo step", () => {
  const changed = edit(initialState(), size(1500, false), size(1300, false), size(1300, true));
  assert.equal(changed.widgetHistory.get("decor").undo.length, 1);
  assert.deepEqual(dimensions(edit(changed, undo)), [1920, 1920]);
});

it("selection leaves redo intact", () => {
  const changed = edit(initialState(), { type: "addTrack", preset: "line" });
  const track = changed.app.widgets[0].config.layers[0];
  const next = edit(
    changed,
    size(1200),
    undo,
    { type: "clearSelection" },
    { type: "selectTrack", trackId: track.id },
    redo,
  );

  assert.deepEqual(dimensions(next), [1200, 1920]);
  assert.deepEqual(next.selectedLayerIds, [track.id]);
});

it("records an upload against the widget it started from", () => {
  const changed = edit(initialState(), {
    type: "appendWidgetAssets",
    widgetId: "snow",
    ids: ["image"],
    target: { atmosphereId: "atmo" },
  });
  const next = edit(changed, undo, select("snow"));
  assert.deepEqual(next.app.widgets[1].config.layers[0].assets, ["image"]);
  assert.deepEqual(edit(next, undo).app.widgets[1].config.layers[0].assets, []);
});

it("restores deleted widgets separately while keeping their ID and history", () => {
  const deleted = edit(initialState(), size(1300), { type: "deleteWidget", id: "decor" }, undo);
  assert.deepEqual(
    deleted.app.widgets.map(({ id }) => id),
    ["snow"],
  );

  const restored = edit(deleted, { type: "restoreDeletedWidget" });
  assert.equal(restored.app.activeWidgetId, "decor");
  assert.deepEqual(dimensions(restored), [1300, 1920]);
  assert.deepEqual(dimensions(edit(restored, undo)), [1920, 1920]);
});

it("finishes an in-progress edit when switching widgets", () => {
  const changed = edit(
    initialState(),
    size(1500, false),
    select("snow"),
    size(1000),
    select("decor"),
  );
  assert.equal(changed.widgetHistory.get("decor").pending, undefined);
  assert.deepEqual(dimensions(edit(changed, undo)), [1920, 1000]);
});

it("reorders atmosphere with lines, and undo restores the mixed layer order", () => {
  const state = edit(
    initialState(),
    { type: "addTrack", preset: "line" },
    { type: "addAtmosphere" },
  );
  const [line, atmosphere] = state.app.widgets[0].config.layers;
  const next = edit(state, { type: "moveTrack", trackId: atmosphere.id, direction: "down" });

  assert.deepEqual(next.app.widgets[0].config.layers, [atmosphere, line]);
  assert.deepEqual(edit(next, undo).app.widgets[0].config.layers, [line, atmosphere]);
});

it("applies a late image upload to the same atmosphere layer after selection changes", () => {
  const state = edit(initialState(), select("snow"), { type: "addAtmosphere" });
  const next = edit(state, {
    type: "appendWidgetAssets",
    widgetId: "snow",
    ids: ["image"],
    target: { atmosphereId: "atmo" },
  });
  const [original, selected] = next.app.widgets[1].config.layers;

  assert.deepEqual(original.assets, ["image"]);
  assert.deepEqual(selected.assets, []);
  assert.deepEqual(next.selectedLayerIds, [selected.id]);
});
