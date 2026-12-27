import assert from "node:assert/strict";
import { it } from "node:test";
import { blank, place, screen, styleFor } from "../scene/scene.js";
import { candidatesAt } from "./picking.js";

it("picks particles inside their contour and ignores the rest of the canvas", () => {
  const item = place("snow", blank, screen, "particles");
  item.points = [
    [0, 0],
    [500, 0],
    [0, 500],
  ];
  item.closed = true;
  const styles = { particles: styleFor("snow") };
  assert.equal(candidatesAt([], [item], styles, [100, 100])[0]?.item, item);
  assert.deepEqual(candidatesAt([], [item], styles, [400, 400]), []);
});

it("ranks smaller closed contours ahead of larger ones and keeps area fills behind strokes", () => {
  const outer = place("lights", blank, screen, "lights");
  outer.points = [
    [0, 0],
    [600, 0],
    [600, 600],
    [0, 600],
  ];
  outer.closed = true;

  const inner = place("lights", blank, screen, "lights2", "lights");
  inner.points = [
    [150, 150],
    [450, 150],
    [450, 450],
    [150, 450],
  ];
  inner.closed = true;

  const snow = place("snow", blank, screen, "snow");
  snow.points = outer.points;
  snow.closed = true;
  const styles = { lights: styleFor("lights"), snow: styleFor("snow") };

  assert.deepEqual(
    candidatesAt([], [snow, outer, inner], styles, [300, 300]).map((c) => c.item),
    [inner, outer, snow],
  );
  assert.equal(candidatesAt([], [outer, snow], styles, [300, 5])[0]?.item, outer);

  const frost = place("textures", blank, screen, "frost");
  assert.equal(
    candidatesAt([], [frost], { frost: styleFor("textures") }, [300, 300])[0]?.item,
    frost,
  );
});
