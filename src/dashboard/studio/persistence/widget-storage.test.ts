import assert from "node:assert/strict";
import { it } from "node:test";
import { blank, place, screen, styleFor } from "../../../shared/scene/scene.js";
import { initialLayout } from "../../../shared/widget/layout.js";
import { isSavedWidget } from "./widget-storage.js";

const layout = initialLayout({ width: 640, height: 1 });
const project = {
  items: [place("lights", blank, screen, "a")],
  styles: { a: styleFor("lights") },
};
const saved = { name: "Camera", created: 1, document: { scene: blank, id: "a", layout, project } };

it("accepts a standalone widget with a one-pixel line and image references", () => {
  const record = structuredClone(saved);
  record.document.project.styles.a.effect.assets = ["img-a"];
  assert.ok(isSavedWidget(record));
});

it("rejects scene placements in a standalone widget", () => {
  const record = structuredClone(saved);
  record.document.project.items = [place("lights", 0, screen, "a")];
  assert.equal(isSavedWidget(record), false);
});

it("rejects an incomplete freeform path", () => {
  const record = structuredClone(saved);
  record.document.layout.shape = "freeform";
  record.document.layout.points = [[12, 34]];
  assert.equal(isSavedWidget(record), false);
});
