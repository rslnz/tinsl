import assert from "node:assert/strict";
import { it } from "node:test";
import { containProject } from "../../shared/geometry/contain.js";
import { blank, H, type Placement, place, screen, styleFor, W } from "../../shared/scene/scene.js";
import { initialLayout, resizeLayout } from "../../shared/widget/layout.js";
import { willContainAdjust } from "./studio-commands.js";

const styles = { lights: styleFor("lights") };

function framePlacement(): Placement {
  return {
    ...place("lights", blank, screen, "lights"),
    points: [
      [0, 0],
      [W, 0],
      [W, H],
      [0, H],
    ],
    contour: "frame",
    closed: true,
  };
}

it("detects when enabling Inside or exiting Auto will adjust overflowing decorations", () => {
  const layout = initialLayout({ width: 1920, height: 1080 });
  const overflowing = { items: [framePlacement()], styles };
  const inside = { ...layout, contain: true, crop: true };

  assert.equal(willContainAdjust(overflowing, layout, inside), true);
  assert.equal(willContainAdjust(overflowing, { ...inside, auto: true }, inside), true);

  const fitted = containProject(overflowing, layout.size);
  assert.equal(willContainAdjust(fitted, layout, inside), false);
});

it("detects when resizing the canvas under Inside will refit decorations", () => {
  const layout = { ...initialLayout({ width: 1920, height: 1080 }), contain: true, crop: true };
  const fitted = containProject({ items: [framePlacement()], styles }, layout.size);

  assert.equal(
    willContainAdjust(fitted, layout, resizeLayout(layout, { width: 1280, height: 720 })),
    true,
  );
  assert.equal(
    willContainAdjust(fitted, layout, resizeLayout(layout, { width: 3840, height: 2160 })),
    false,
  );
  assert.equal(
    willContainAdjust(fitted, layout, resizeLayout(layout, { width: 1920, height: 1 })),
    false,
  );

  const clip = { ...layout, contain: false, crop: true };
  assert.equal(
    willContainAdjust(fitted, clip, resizeLayout(clip, { width: 1280, height: 720 })),
    false,
  );
});
