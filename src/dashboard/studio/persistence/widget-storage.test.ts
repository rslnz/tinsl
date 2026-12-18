import assert from "node:assert/strict";
import { it } from "node:test";
import { blank, place, screen, styleFor } from "../../../shared/scene/scene.js";
import { initialLayout } from "../../../shared/widget/layout.js";
import {
  duplicateWidget,
  isSavedWidget,
  recoverWidget,
  restoreWidget,
  serializeWidget,
  widgetChanged,
  widgetWrite,
} from "./widget-storage.js";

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

it("ignores selection changes and equivalent widget snapshots", () => {
  const next = structuredClone(saved.document);
  next.id = "";
  assert.equal(widgetChanged(saved.document, next), false);
});

it("recognizes changes to widget layout without a decoration edit", () => {
  const next = { ...saved.document, layout: { ...layout, crop: !layout.crop } };
  assert.equal(widgetChanged(saved.document, next), true);
});

it("recognizes decoration edits with the same selection", () => {
  const next = structuredClone(saved.document);
  next.project.styles.a.effect.size = 37;
  assert.equal(widgetChanged(saved.document, next), true);
});

it("duplicates the document with its exact canvas size, independent settings and fresh history", () => {
  const original = restoreWidget({
    ...saved,
    document: {
      ...saved.document,
      layout: {
        ...initialLayout({ width: 16384, height: 1080 }),
        crop: true,
        auto: true,
        contain: true,
      },
    },
  });
  const copy = duplicateWidget(original, "Copy");
  assert.ok(copy);
  assert.notEqual(copy.id, original.id);
  assert.notEqual(copy.file.key, original.file.key);
  assert.deepEqual(copy.history.last, original.history.last);
  assert.notEqual(copy.history.last?.project, original.history.last?.project);
  assert.ok(isSavedWidget(serializeWidget(copy)));
});

it("saves an independent copy instead of overwriting another tab's changes", () => {
  const next = { ...saved, name: "New" };
  const change = widgetWrite("widget:one", saved, { ...saved, name: "Other" }, next);
  assert.ok(change?.value);
  assert.notEqual(change.key, "widget:one");
  assert.equal(change.value.document, next.document);
  assert.equal(change.value.name, "New (copy)");
});

it("does not resurrect a deleted widget for a selection change", () => {
  assert.equal(
    widgetWrite("widget:one", saved, undefined, {
      ...saved,
      document: { ...saved.document, id: "" },
    }),
    undefined,
  );
});

it("does not delete a newer version saved in another tab", () => {
  assert.equal(widgetWrite("widget:one", saved, { ...saved, name: "New" }, null), undefined);
});

it("recovers oversized copies from their stored output margins only when needed", () => {
  const size = { width: 16444, height: 1144, pads: [23, 30, 41, 30] };
  const old = { ...saved, document: { ...saved.document, layout: initialLayout(size) } };
  assert.deepEqual(recoverWidget(old)?.document.layout?.size, { width: 16384, height: 1080 });
  assert.equal(recoverWidget(saved), saved);
  assert.equal(
    recoverWidget({
      ...old,
      document: { ...old.document, layout: initialLayout({ ...size, width: 17000 }) },
    }),
    undefined,
  );
});

it("does not fork a content edit when another tab only changed selection", () => {
  const remote = { ...saved, document: { ...saved.document, id: "" } };
  assert.equal(
    widgetWrite("widget:one", saved, remote, { ...saved, name: "New" })?.key,
    "widget:one",
  );
});
