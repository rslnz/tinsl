import { useLayoutEffect, useState } from "react";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { blank, type Project } from "../../../shared/scene/scene.js";
import { isSceneProject } from "../../../shared/scene/validation.js";
import { initialLayout, shapeItem, type WidgetLayout } from "../../../shared/widget/layout.js";
import { isRecord } from "../../../shared/widget/schema.js";
import { initialView, type WidgetView } from "../canvas/zoom.js";
import type { DocumentState, WorkspaceHistory } from "../use-history.js";
import { empty, hasUnsavedChanges, read, storedKeys, updateStored, write } from "./storage.js";

const prefix = "widget:";
export const selectionKey = "selected-widget";

export interface LocalWidget {
  // Keep the mounted editor and focus when a write moves to a conflict copy.
  id: string;
  file: { key: string };
  name: string;
  created: number;
  history: WorkspaceHistory;
  view: WidgetView;
}

export interface SavedWidget {
  name: string;
  created: number;
  document: DocumentState;
}

function validSize(value: unknown): value is Video {
  return (
    isRecord(value) &&
    [value.width, value.height].every(
      (n) => typeof n === "number" && Number.isSafeInteger(n) && n > 0 && n <= 16384,
    )
  );
}

function validLayout(value: unknown): value is WidgetLayout {
  if (
    !isRecord(value) ||
    typeof value.crop !== "boolean" ||
    (value.contain !== undefined && typeof value.contain !== "boolean") ||
    (value.auto !== undefined && typeof value.auto !== "boolean") ||
    !validSize(value.size) ||
    !validSize(value.frameSize)
  )
    return false;

  if (
    value.shape !== "frame" &&
    value.shape !== "line" &&
    value.shape !== "circle" &&
    value.shape !== "freeform"
  )
    return false;

  if (value.points === undefined) return value.shape !== "freeform";

  return (
    Array.isArray(value.points) &&
    value.points.length >= 2 &&
    value.points.every(
      (point) => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite),
    )
  );
}

export function isSavedWidget(value: unknown): value is SavedWidget {
  if (
    !isRecord(value) ||
    typeof value.name !== "string" ||
    !value.name.trim() ||
    !Number.isFinite(value.created)
  )
    return false;

  const doc = value.document;

  return (
    isRecord(doc) &&
    doc.scene === blank &&
    typeof doc.id === "string" &&
    validLayout(doc.layout) &&
    isSceneProject(doc.project) &&
    doc.project.items.every((item) => item.scene === blank)
  );
}

function restore(id: string, { name, created, document }: SavedWidget): LocalWidget {
  const { layout, project } = document;
  // Older widgets applied one shared shape to every decoration.
  if (layout && layout.auto === undefined) {
    document = {
      ...document,
      layout: { ...initialLayout(layout.size), crop: layout.crop },
      project: { ...project, items: project.items.map((item) => shapeItem(item, layout)) },
    };
  }

  return {
    id: crypto.randomUUID(),
    file: { key: id },
    name,
    created,
    history: { last: document, back: [], forward: [] },
    view: initialView(),
  };
}

// Selection is saved with the widget, but changing it isn't a content edit.
export function widgetChanged(before: DocumentState, after: DocumentState): boolean {
  return (
    (before.layout !== after.layout &&
      JSON.stringify(before.layout) !== JSON.stringify(after.layout)) ||
    (before.project !== after.project &&
      JSON.stringify(before.project) !== JSON.stringify(after.project))
  );
}

export function serializeWidget(widget: LocalWidget): SavedWidget | null {
  const document = widget.history.last;
  if (!document) return null;

  return { name: widget.name, created: widget.created, document };
}

export function restoreWidget(saved: SavedWidget): LocalWidget {
  return restore(prefix + crypto.randomUUID(), saved);
}

export function duplicateWidget(widget: LocalWidget, name: string): LocalWidget | undefined {
  const document = widget.history.last;
  if (!document) return;

  return restoreWidget({ name, created: Date.now(), document: structuredClone(document) });
}

export function createWidget(name: string, size: Video, project: Project = empty): LocalWidget {
  if (!validSize(size)) throw Error("Invalid widget dimensions.");
  return restore(prefix + crypto.randomUUID(), {
    name,
    created: Date.now(),
    document: {
      scene: blank,
      id: project.items[0]?.id ?? "",
      project,
      layout: initialLayout(size),
    },
  });
}

// A previous Duplicate action saved the padded output as the canvas. Only
// repair otherwise unreadable copies, never resize a valid user document.
export function recoverWidget(value: unknown): SavedWidget | undefined {
  if (isSavedWidget(value)) return value;
  if (!isRecord(value) || !isRecord(value.document) || !isRecord(value.document.layout)) return;
  const { size } = value.document.layout;
  if (!isRecord(size) || validSize(size) || !Array.isArray(size.pads) || size.pads.length !== 4)
    return;
  if (!size.pads.every((n: unknown) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0))
    return;
  if (typeof size.width !== "number" || typeof size.height !== "number") return;

  const [t, r, b, l] = size.pads as [number, number, number, number];
  const original = { width: size.width - l - r, height: size.height - t - b };
  if (!validSize(original)) return;

  const layout = { ...value.document.layout, size: original, frameSize: original };
  const recovered = { ...value, document: { ...value.document, layout } };
  return isSavedWidget(recovered) ? recovered : undefined;
}

export function loadWidgets() {
  const widgets: LocalWidget[] = [];

  const keys = storedKeys(prefix);
  for (const key of keys) {
    const value = recoverWidget(read(key));
    if (value) widgets.push(restore(key, value));
  }

  return {
    widgets: widgets.sort((a, b) => a.created - b.created),
    skipped: keys.length - widgets.length,
  };
}

export function selectedIndex(list: LocalWidget[]) {
  const selected = read(selectionKey);

  return Math.max(
    0,
    list.findIndex((widget) => widget.file.key === selected),
  );
}

export function rememberSelection(widget?: LocalWidget) {
  void write(selectionKey, widget?.file.key ?? null);
}

function sameWidget(a: unknown, b: unknown) {
  if (a === b) return true;
  if (!isSavedWidget(a) || !isSavedWidget(b)) return JSON.stringify(a) === JSON.stringify(b);
  return a.name === b.name && a.created === b.created && !widgetChanged(a.document, b.document);
}

export function widgetWrite(
  key: string,
  expected: unknown,
  stored: unknown,
  next: SavedWidget | null,
) {
  if (sameWidget(expected, stored)) return { key, value: next };
  // A stale delete or a selection change must not recreate another tab's widget.
  if (!next || sameWidget(expected, next)) return;
  return {
    key: prefix + crypto.randomUUID(),
    value: { ...next, name: `${next.name} (copy)`, created: Date.now() },
  };
}

export async function deleteWidget(widget: LocalWidget) {
  const result = await updateStored(widget.file, (key, expected, stored) =>
    widgetWrite(key, expected, stored, null),
  );
  return !!result;
}

type OnConflict = (copy: LocalWidget, original?: LocalWidget) => void;

async function saveWidget(widget: LocalWidget, document: DocumentState, onConflict: OnConflict) {
  const { file } = widget;
  const start = file.key;
  const result = await updateStored(file, (key, expected, stored) => {
    const { name, created } = key !== start && isSavedWidget(expected) ? expected : widget;
    return widgetWrite(key, expected, stored, { name, created, document });
  });

  if (!result || result.key === file.key || !isSavedWidget(result.value)) return;
  const prior = file.key;
  file.key = result.key;
  const { name, created } = result.value;
  const copy = { ...widget, name, created };
  if ((read(selectionKey) ?? prior) === prior) rememberSelection(copy);
  onConflict(copy, isSavedWidget(result.stored) ? restore(prior, result.stored) : undefined);
}

export function useWidgetSave(widget: LocalWidget | undefined, onConflict: OnConflict) {
  const document = widget?.history.last;
  const [issue, report] = useState(() => !!widget && hasUnsavedChanges(widget.file.key));

  useLayoutEffect(() => {
    if (!widget || !document) return;
    const saved = read(widget.file.key);
    if (isRecord(saved) && saved.document === document && saved.name === widget.name) return;

    let active = true;
    void saveWidget(widget, document, onConflict).then(
      () => {
        if (active) report(false);
      },
      () => {
        if (active) report(true);
      },
    );
    return () => {
      active = false;
    };
  }, [widget, document, onConflict]);

  return issue;
}
