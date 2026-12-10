import assert from "node:assert/strict";
import { it } from "node:test";
import { createDefaultAppState } from "@tinsl/shared";
import { editorReducer, loadInitialStoreState } from "./editor-store.ts";

const select = (id) => ({ type: "selectWidget", id });
const size = (w, record) => ({ type: "setSize", size: { w, h: 1080 }, record });
const undo = { type: "undo" };
const redo = { type: "redo" };

function initialState() {
  return { ...loadInitialStoreState(), app: createDefaultAppState("decor", "snow") };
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
  const track = changed.app.widgets[0].config.tracks[0];
  const next = edit(
    changed,
    size(1200),
    undo,
    { type: "clearSelection" },
    { type: "selectTrack", trackId: track.id },
    redo,
  );

  assert.deepEqual(dimensions(next), [1200, 1920]);
  assert.deepEqual(next.selectedTrackIds, [track.id]);
});

it("records an upload against the widget it started from", () => {
  const changed = edit(initialState(), {
    type: "appendWidgetAssets",
    widgetId: "snow",
    ids: ["image"],
  });
  const next = edit(changed, undo, select("snow"));
  assert.deepEqual(next.app.widgets[1].config.assets, ["image"]);
  assert.deepEqual(edit(next, undo).app.widgets[1].config.assets, []);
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
