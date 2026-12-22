import assert from "node:assert/strict";
import { it } from "node:test";
import { blank, place, screen, styleFor } from "../scene/scene.js";
import { anchored } from "./anchors.js";
import { splitCorners, splitZone, syncProjectDividers } from "./dividers.js";

it("follows a resized corner and interpolates free dividers", () => {
  const style = splitCorners(styleFor("lights"), true, [0, 0.3, 0.5, 0.8]);
  const split = splitZone(style, true, 0);
  assert.ok(split.dividers);
  const result = anchored(split.dividers, [0, 0.375, 0.5, 0.875]);
  assert.deepEqual(result.cuts, [0, 0.1875, 0.375, 0.5, 0.875]);
});

it("restores a zone spanning the seam after opening and closing the path", () => {
  const style = styleFor("lights");
  style.dividers = { cuts: [0.25, 0.75], closed: true };
  style.effect.segmentOverrides = { 1: { glow: 40 } };
  const item = place("lights", blank, screen, "a");
  const size = { width: 1280, height: 720 };
  const opened = syncProjectDividers(
    { items: [{ ...item, edge: "Top" }], styles: { [item.style]: style } },
    size,
  );
  const closed = syncProjectDividers({ ...opened, items: [{ ...item, edge: "Around" }] }, size);
  assert.deepEqual(closed.styles[item.style]?.dividers?.cuts, [0.25, 0.75]);
  assert.deepEqual(
    closed.styles[item.style]?.effect.segmentOverrides,
    style.effect.segmentOverrides,
  );
});

it("uses open dividers on a one-pixel widget without losing the closed path or its styles", () => {
  const item = place("lights", blank, screen, "a");
  item.points = [
    [0, 0],
    [1280, 0],
    [1280, 720],
    [0, 720],
  ];
  item.closed = true;
  const style = splitCorners(styleFor("lights"), true, [0, 0.32, 0.5, 0.82]);
  style.effect.segmentOverrides = { 1: { glow: 25 } };
  const project = { items: [item], styles: { a: style } };

  const line = syncProjectDividers(project, { width: 1920, height: 1 });
  assert.equal(line.items[0], item);
  assert.equal(line.styles.a?.dividers?.closed, false);
  assert.deepEqual(line.styles.a?.dividers?.cuts, [0.32, 0.5, 0.82]);

  const restored = syncProjectDividers(line, { width: 1920, height: 1080 });
  assert.equal(restored.styles.a?.dividers?.closed, true);
  assert.deepEqual(restored.styles.a?.dividers?.cuts, style.dividers?.cuts);
  assert.deepEqual(restored.styles.a?.dividers?.pins, style.dividers?.pins);
  assert.deepEqual(restored.styles.a?.effect.segmentOverrides, style.effect.segmentOverrides);
});

it("preserves the seam when the only remaining divider would form an invalid loop", () => {
  const item = place("lights", 0, screen, "a");
  const style = styleFor("lights");
  style.dividers = { cuts: [0.5], closed: false, splitSeam: true };
  const project = syncProjectDividers(
    { items: [item, { ...item, id: "other", scene: 1, edge: "Top" }], styles: { a: style } },
    { width: 1280, height: 720 },
  );
  assert.deepEqual(project.styles[project.items[0]?.style ?? ""]?.dividers?.cuts, [0, 0.5]);
  assert.equal(project.styles.a, style);
  assert.equal(project.items[1]?.style, "a");
});
