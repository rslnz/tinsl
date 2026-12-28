import assert from "node:assert/strict";
import { it } from "node:test";
import { DECORATION_VERSION } from "../../../shared/decoration-format.js";
import { blank, place, screen, styleFor } from "../../../shared/scene/scene.js";
import { clipsLayout, initialLayout } from "../../../shared/widget/layout.js";
import { documentEdit } from "../use-history.js";
import {
  duplicateWidget,
  isSavedWidget,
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

it("saves an independent copy instead of overwriting another tab's changes", async () => {
  const next = { ...saved, name: "New" };
  const change = await widgetWrite("widget:one", saved, { ...saved, name: "Other" }, next);
  assert.ok(change?.value);
  assert.notEqual(change.key, "widget:one");
  assert.equal(change.value.document, next.document);
  assert.equal(change.value.name, "New (copy)");
});

it("does not resurrect a deleted widget for a selection change", async () => {
  assert.equal(
    await widgetWrite("widget:one", saved, undefined, {
      ...saved,
      document: { ...saved.document, id: "" },
    }),
    undefined,
  );
});

it("does not delete a newer version saved in another tab", async () => {
  assert.equal(await widgetWrite("widget:one", saved, { ...saved, name: "New" }, null), undefined);
});

it("does not fork a content edit when another tab only changed selection", async () => {
  const remote = { ...saved, document: { ...saved.document, id: "" } };
  assert.equal(
    (await widgetWrite("widget:one", saved, remote, { ...saved, name: "New" }))?.key,
    "widget:one",
  );
});

it("upgrades unmarked data before editing without mutating the stored record", () => {
  const widget = restoreWidget(saved);
  assert.equal(widget.history.last?.project.schemaVersion, DECORATION_VERSION);
  const encoded = serializeWidget(widget);
  assert.equal(encoded?.document.project.schemaVersion, DECORATION_VERSION);
  assert.ok(!("schemaVersion" in project));
  assert.ok(encoded);
  assert.equal(widgetChanged(saved.document, encoded.document), false);
});

it("keeps the original crop and extensions when opening a v1 widget with Keep Inside", async () => {
  const frame = { ...initialLayout({ width: 800, height: 500 }), crop: false, extra: 7 };
  const old = {
    ...saved,
    document: {
      ...saved.document,
      project: { ...project, schemaVersion: 1 },
      layout: { ...frame, contain: true },
    },
  };
  assert.ok(isSavedWidget(old));
  const widget = restoreWidget(old);
  const doc = widget.history.last;
  assert.ok(doc?.layout);
  assert.deepEqual(doc.layout, frame);
  assert.equal(clipsLayout(doc.layout), false);
  assert.equal(doc.project.schemaVersion, DECORATION_VERSION);
  assert.equal(old.document.layout.contain, true);

  const upgraded = serializeWidget(widget);
  assert.equal((await widgetWrite("widget:a", old, upgraded, null))?.key, "widget:a");
  assert.equal(await widgetWrite("widget:a", old, { ...old, name: "Remote" }, upgraded), undefined);
});

it("rejects invalid v1 containment before stripping it", () => {
  const invalid = { ...saved.document, layout: { ...layout, contain: 1 } };
  assert.equal(isSavedWidget({ ...saved, document: invalid }), false);

  const items = [{ ...project.items[0], contain: "yes" }];
  const document = { ...saved.document, project: { ...project, items, schemaVersion: 1 } };
  assert.equal(isSavedWidget({ ...saved, document }), false);
});

it("keeps a newer widget intact when another tab edits its old copy", async () => {
  const future = {
    ...saved,
    document: { ...saved.document, project: { ...project, schemaVersion: DECORATION_VERSION + 1 } },
  };
  assert.equal(isSavedWidget(future), false);
  const change = await widgetWrite("widget:a", saved, future, { ...saved, name: "Changed" });
  assert.ok(change && change.key !== "widget:a");
});

it("keeps widget extensions separate from editor state when renaming and duplicating", () => {
  const extra = { id: "external", file: { owner: "test" }, future: { mode: "night" } };
  const savedWithExtras = { ...saved, ...extra };

  const original = restoreWidget(savedWithExtras);
  original.name = "Renamed";
  assert.notEqual(original.id, extra.id);

  const encoded = serializeWidget(original);
  assert.ok(encoded);
  assert.deepEqual(encoded, {
    ...savedWithExtras,
    name: "Renamed",
    document: { ...saved.document, project: { ...project, schemaVersion: DECORATION_VERSION } },
  });

  const copy = duplicateWidget(original, "New");
  assert.ok(copy);

  const duplicate = serializeWidget(copy);
  assert.ok(duplicate && "future" in duplicate);
  assert.deepEqual(duplicate.future, extra.future);
  assert.notEqual(duplicate.future, extra.future);
});

it("protects extension-only writes from a stale tab", async () => {
  const remote = { ...saved, future: { value: 1 } };
  assert.equal(
    await widgetWrite("widget:a", saved, remote, serializeWidget(restoreWidget(saved))),
    undefined,
  );

  const changed = { ...saved, name: "Local" };
  for (const stored of [
    remote,
    { ...saved, document: { ...saved.document, future: 2 } },
    { ...saved, document: { ...saved.document, project: { ...project, future: 3 } } },
  ]) {
    const copy = await widgetWrite("widget:a", saved, stored, changed);
    assert.ok(copy && copy.key !== "widget:a");
    assert.equal(await widgetWrite("widget:a", saved, stored, null), undefined);
  }
});

it("keeps document fields on an edit while allowing a selection reset and a scene change", () => {
  const extra = { custom: { gamma: 2 } };
  const widget = restoreWidget({ ...saved, document: { ...saved.document, ...extra } });
  const doc = widget.history.last;
  assert.ok(doc);

  const edit = { scene: blank, id: "", project: { items: [], styles: {} } };
  widget.history.last = documentEdit(doc, edit);

  assert.deepEqual(serializeWidget(widget)?.document, {
    ...extra,
    ...edit,
    layout,
    project: { ...edit.project, schemaVersion: DECORATION_VERSION },
  });

  const scene = { ...edit, scene: 0 };
  assert.deepEqual(documentEdit(doc, scene), scene);
});

it("protects binary extensions during migration, deletion and concurrent edits", async () => {
  const old = { ...saved, extra: new Blob(["abc"]) };
  const remote = { ...old, extra: new Blob(["def"]) };
  const next = serializeWidget(restoreWidget(old));
  assert.ok(next);

  assert.equal(await widgetWrite("widget:a", old, remote, null), undefined);
  assert.equal(await widgetWrite("widget:a", old, remote, next), undefined);
  const change = await widgetWrite("widget:a", old, remote, { ...next, name: "Local" });
  assert.ok(change && change.key !== "widget:a");
  assert.equal((await widgetWrite("widget:a", old, structuredClone(old), next))?.key, "widget:a");
});
