import assert from "node:assert/strict";
import { it } from "node:test";
import { blank, place, type Source, screen, styleFor } from "../../../shared/scene/scene.js";
import { layerEntries, reorderEntries, reorderWithinShape } from "./layer-order.js";

const lights = styleFor("lights");
const tinsel = styleFor("tinsel");
const snow = styleFor("snow");
const other: Source = { id: "cam", name: "Camera", box: [0, 0, 400, 300], z: 2 };

it("lists entries front-to-back so the last rendered item appears at the top", () => {
  const a = { ...place("lights", blank, screen, "a", "s1"), contour: "c1" };
  const b = { ...place("tinsel", blank, screen, "b", "s2"), contour: "c1" };
  const c = place("snow", blank, screen, "c", "s3");
  const entries = layerEntries([a, b, c], { s1: lights, s2: tinsel, s3: snow });

  assert.equal(entries.length, 2);
  assert.equal(entries[0]?.kind, "weather");
  assert.equal(entries[0]?.id, "c");
  assert.equal(entries[1]?.kind, "shape");
  assert.deepEqual(
    entries[1]?.items.map((item) => item.id),
    ["b", "a"],
  );
});

it("reorders top-level entries while keeping other sources untouched", () => {
  const foreign = place("lights", blank, other, "x", "s1");
  const a = { ...place("lights", blank, screen, "a", "s1"), contour: "c1" };
  const b = { ...place("tinsel", blank, screen, "b", "s2"), contour: "c1" };
  const c = place("snow", blank, screen, "c", "s3");
  const all = [a, foreign, b, c];
  const entries = layerEntries([a, b, c], { s1: lights, s2: tinsel, s3: snow });

  // Move snow (index 0, top/front) below the shape (index 1, bottom/back).
  const next = reorderEntries(all, entries, "c", 1);
  assert.ok(next);
  assert.deepEqual(
    next.map((item) => item.id),
    ["c", "x", "a", "b"],
  );
});

it("reorders decorations inside a shared shape without changing top-level order", () => {
  const a = { ...place("lights", blank, screen, "a", "s1"), contour: "c1" };
  const b = { ...place("tinsel", blank, screen, "b", "s2"), contour: "c1" };
  const c = place("snow", blank, screen, "c", "s3");
  const all = [a, b, c];
  const entries = layerEntries(all, { s1: lights, s2: tinsel, s3: snow });

  // Inside c1, front-to-back is [b, a]. Move a (index 1) to index 0 (front).
  const next = reorderWithinShape(all, entries, "c1", "a", 0);
  assert.ok(next);
  assert.deepEqual(
    next.map((item) => item.id),
    ["b", "a", "c"],
  );
});
