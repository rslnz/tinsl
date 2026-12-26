import assert from "node:assert/strict";
import { it } from "node:test";
import { blank, place, screen, styleFor } from "../../../shared/scene/scene.js";
import { cornerStops } from "../../../shared/zones/anchors.js";
import { splitCorners } from "../../../shared/zones/dividers.js";
import { overflowZonesOf } from "../../../shared/zones/overflow.js";

const size = { width: 1280, height: 720 };

it("flags vertical and bottom frame sides for hanging, vertical and top for stakes, and only bottom for sag", () => {
  const item = place("lights", blank, screen, "a", "s1");
  const style = splitCorners(styleFor("lights"), true, cornerStops(item, size));
  const result = overflowZonesOf(item, style, size);

  assert.deepEqual(result, { down: [1, 2, 3], up: [0, 1, 3], sag: [2], count: 4 });
});

it("flags both lower edges of a diamond for hanging and sag, and both upper edges for stakes", () => {
  const item = {
    ...place("lights", blank, screen, "b", "s1"),
    points: [
      [640, 100],
      [1000, 360],
      [640, 620],
      [280, 360],
    ] as [number, number][],
    closed: true,
  };
  const style = splitCorners(styleFor("lights"), true, cornerStops(item, size));
  const result = overflowZonesOf(item, style, size);

  assert.deepEqual(result, { down: [1, 2], up: [0, 3], sag: [1, 2], count: 4 });
});
