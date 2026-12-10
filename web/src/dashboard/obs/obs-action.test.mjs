import assert from "node:assert/strict";
import { it } from "node:test";
import { placementFromScenes, presentObsAction } from "./obs-action.ts";

it("offers to add an unbound widget even when OBS is already connected", () => {
  assert.deepEqual(
    presentObsAction({ connection: "connected", source: "unbound", placed: false }),
    {
      label: "Add to OBS",
    },
  );
});

it("offers management with a green indicator once the widget source is found", () => {
  assert.deepEqual(presentObsAction({ connection: "connected", source: "linked", placed: true }), {
    label: "OBS scenes",
    indicator: "ready",
    hint: "Widget source found in OBS.",
  });
});

it("keeps management available for a saved source after disconnection", () => {
  const action = presentObsAction({ connection: "reconnecting", source: "unknown", placed: true });
  assert.deepEqual(action, {
    label: "OBS scenes",
    indicator: "attention",
    hint: "Reconnecting to OBS…",
  });
});

it("distinguishes a missing source from an unbound widget", () => {
  const action = presentObsAction({ connection: "connected", source: "missing", placed: true });
  assert.equal(action.label, "OBS scenes");
  assert.equal(action.indicator, "attention");
  assert.match(action.hint, /scene collection/);
});

it("reports connection errors without implying a new widget is linked", () => {
  const action = presentObsAction({
    connection: "failed",
    source: "unbound",
    placed: false,
    error: "Local access is blocked.",
  });
  assert.deepEqual(action, {
    label: "Add to OBS",
    indicator: "attention",
    hint: "Local access is blocked.",
  });
});

it("retains Add to OBS after OBS fails to add a source with a reserved binding", () => {
  assert.deepEqual(
    presentObsAction({ connection: "connected", source: "missing", placed: false }),
    {
      label: "Add to OBS",
    },
  );
});

it("returns to Add to OBS after the last scene item is removed", () => {
  const placed = placementFromScenes({ Camera: false, Break: false }, ["Camera", "Break"]);
  assert.equal(
    presentObsAction({ connection: "connected", source: "linked", placed }).label,
    "Add to OBS",
  );
});

it("does not treat a scene lookup failure as an empty placement", () => {
  assert.equal(placementFromScenes({ Camera: false, Break: undefined }), undefined);
  assert.equal(placementFromScenes({ Camera: true, Break: undefined }), true);
});
