import assert from "node:assert/strict";
import { it } from "node:test";
import { type Placement, place, screen, styleFor } from "../shared/scene/scene.js";
import {
  activeSelection,
  inspectorModes,
  selectContour,
  selectZones,
  toggleZone,
} from "./frame-selection.js";

const source = place("lights", 0, screen, "a");
const path: Placement = {
  ...source,
  points: [
    [0, 0],
    [120, 0],
  ],
};
const lights = { ...styleFor("lights"), dividers: { closed: false, cuts: [0.5] } };

it("offers zones on contour decorations but not on points or area effects", () => {
  for (const kind of ["lights", "lighting", "neon", "tinsel", "cap", "icicles"] as const) {
    const style = styleFor(kind);
    assert.deepEqual(inspectorModes(path, style), ["general", "contour", "zones"]);
    assert.deepEqual(inspectorModes(source, style), ["general", "zones"]);
    assert.deepEqual(inspectorModes({ ...source, pointShape: { x: 50, y: 50 } }, style), [
      "general",
    ]);
  }

  for (const kind of ["textures", "snow"] as const)
    assert.deepEqual(inspectorModes(path, styleFor(kind)), ["general", "contour"]);
});

it("selects zones independently from editing one zone's boundaries", () => {
  const editing = selectZones("a", [0], true);
  const multiple = toggleZone(editing, "a", 1);
  assert.deepEqual(multiple, selectZones("a", [0, 1]));
  assert.deepEqual(toggleZone(multiple, "a", 0), selectZones("a", [1]));
  assert.equal(selectZones("a", [0, 1], true).boundaries, false);
  assert.deepEqual(toggleZone(editing, "b", 1), selectZones("b", [1]));
});

it("drops a selection when its owner or editing tool is gone", () => {
  assert.equal(activeSelection(selectZones("b", [1]), path, lights), null);
  assert.equal(activeSelection(selectContour("a", [0]), source, lights), null);
  assert.equal(activeSelection(selectZones("a"), path, styleFor("textures")), null);
});

it("keeps the tool but clears a selection containing a removed point or zone", () => {
  assert.deepEqual(activeSelection(selectContour("a", [0, 2]), path, lights), selectContour("a"));
  assert.deepEqual(activeSelection(selectZones("a", [2], true), path, lights), selectZones("a"));
  const valid = selectZones("a", [1], true);
  assert.equal(activeSelection(valid, path, lights), valid);
  assert.equal(activeSelection(selectZones("a", [0, 1]), path, lights), null);
});
