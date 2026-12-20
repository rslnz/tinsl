import assert from "node:assert/strict";
import { it } from "node:test";
import { type Placement, place, screen, styleFor } from "../../../shared/scene/scene.js";
import { selectContour, selectShape, selectZones } from "../../frame-selection.js";
import type { DocumentState } from "../use-history.js";
import { restoreFocus } from "./path-history.js";

const a = place("lights", 0, screen, "a", "s");
const b = place("lights", 0, screen, "b", "s");

function snapshot(count: number, id = "a", cuts = [0.3, 0.6]): DocumentState {
  const path: Placement = {
    ...a,
    points: Array.from({ length: count }, (_, i) => [i * 100, 0]),
  };
  const style = { ...styleFor("lights"), dividers: { closed: false, cuts } };
  return { id, scene: 0, project: { items: [path, b], styles: { s: style } } };
}

it("restores the point selected before an insertion", () => {
  const prior = selectContour("a", [1]);
  const result = restoreFocus(snapshot(4), snapshot(3), selectContour("a", [2]), prior);
  assert.deepEqual(result.selection, prior);
});

it("does not reopen point editing after navigating to style", () => {
  const result = restoreFocus(snapshot(4), snapshot(3), null, selectContour("a", [0]));
  assert.equal(result.selection, null);
});

it("keeps whole-shape editing separate from point editing", () => {
  const shape = selectShape("a");
  const result = restoreFocus(snapshot(4), snapshot(3), shape, selectContour("a", [1]));
  assert.deepEqual(result.selection, shape);
});

it("keeps the current segment when undoing a style edit", () => {
  const active = selectZones("a", [1]);
  const result = restoreFocus(snapshot(3), snapshot(3), active, selectZones("a", [0]));
  assert.deepEqual(result.selection, active);
});

it("restores segment indices when undoing a split", () => {
  const split = snapshot(3, "a", [0.15, 0.3, 0.6]);
  const prior = selectZones("a", [0]);
  const result = restoreFocus(split, snapshot(3), selectZones("a", [1]), prior);
  assert.deepEqual(result.selection, prior);
});

it("restores the project without switching to another surviving decoration", () => {
  const saved = snapshot(3, "b");
  const active = selectContour("a", [0]);
  const result = restoreFocus(snapshot(3), saved, active, selectZones("b", [1]));
  assert.equal(result.doc.id, "a");
  assert.equal(result.doc.project, saved.project);
  assert.deepEqual(result.selection, active);
  assert.equal(saved.id, "b");
});

it("falls back to the saved decoration if only an empty shape remains", () => {
  const saved = snapshot(3, "b");
  saved.project.items = [{ ...a, style: "" }, b];
  const previous = selectZones("b", [0]);
  assert.deepEqual(restoreFocus(snapshot(3), saved, selectContour("a"), previous), {
    doc: saved,
    selection: previous,
  });
});

it("keeps the destination of a cross-scene undo", () => {
  const saved = snapshot(3, "b");
  saved.scene = 1;
  saved.project.items = [a, { ...b, scene: 1 }];
  assert.equal(restoreFocus(snapshot(3), saved, null, null).doc, saved);
});
