import assert from "node:assert/strict";
import { it } from "node:test";
import { place, screen, styleFor } from "../../shared/scene/scene.js";
import { sceneSummaries, sourceSummaries } from "./layer-summary.js";

it("distinguishes a reusable contour from an empty scene and visible output", () => {
  const placeholder = { ...place("lights", 0, screen, "shape"), contour: "shape", style: "" };
  const [onlyShape, empty] = sceneSummaries({ items: [placeholder], styles: {} }, 2);
  assert.deepEqual(onlyShape, { count: 0, emptyShapes: 1, hidden: false, hasVisible: false });
  assert.equal(empty?.emptyShapes, 0);
});

it("counts suspended decorations without enabling a redundant source toggle", () => {
  const suspended = { ...place("lights", 0, screen, "a"), suspended: true, hidden: true };
  const project = { items: [suspended], styles: { a: styleFor("lights") }, hiddenSources: [] };
  const summary = sourceSummaries(project.items, 0, project)(screen);
  assert.equal(summary.toggleDisabled, true);
  assert.equal(summary.count, 1);
  assert.equal(sceneSummaries(project, 1)[0]?.hasVisible, false);
});
