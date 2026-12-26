import { useLayoutEffect, useState } from "react";
import { UnsupportedDecorations, versioned } from "../../../shared/decoration-format.js";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { isRecord } from "../../../shared/index.js";
import { blank, type Project } from "../../../shared/scene/scene.js";
import { checkProjectFormat, isSceneProject } from "../../../shared/scene/validation.js";
import { initialLayout, type WidgetLayout } from "../../../shared/widget/layout.js";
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
  extensions?: Record<string, unknown>;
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

  return value.shape === "frame" || value.shape === "line";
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

function restore(id: string, { name, created, document, ...extensions }: SavedWidget): LocalWidget {
  return {
    id: crypto.randomUUID(),
    file: { key: id },
    name,
    created,
    extensions,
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
      JSON.stringify([before.project.items, before.project.styles]) !==
        JSON.stringify([after.project.items, after.project.styles]))
  );
}

export function savedWidget({ document, ...fields }: SavedWidget): SavedWidget {
  return { ...fields, document: { ...document, project: versioned(document.project) } };
}

function widgetHeader({ name, created, extensions }: LocalWidget) {
  return { ...extensions, name, created };
}

export function serializeWidget(widget: LocalWidget): SavedWidget | null {
  const document = widget.history.last;
  if (!document) return null;

  return savedWidget({ ...widgetHeader(widget), document });
}

export function restoreWidget(saved: SavedWidget): LocalWidget {
  return restore(prefix + crypto.randomUUID(), saved);
}

export function duplicateWidget(widget: LocalWidget, name: string): LocalWidget | undefined {
  const document = widget.history.last;
  if (!document) return;

  return restoreWidget(
    structuredClone({ ...widget.extensions, name, created: Date.now(), document }),
  );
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

function unavailableWidget(key: string, raw: unknown) {
  if (!isRecord(raw) || !isRecord(raw.document)) return;
  let problem = "This widget could not be read. Its original data was kept.";
  try {
    checkProjectFormat(raw.document.project);
  } catch (error) {
    if (error instanceof UnsupportedDecorations) problem = error.message;
  }

  return {
    key,
    name: typeof raw.name === "string" ? raw.name : "Widget",
    created: typeof raw.created === "number" ? raw.created : 0,
    problem,
  };
}

export function loadWidgets() {
  const incompatible: { key: string; name: string; created: number; problem: string }[] = [];
  const widgets: LocalWidget[] = [];

  for (const key of storedKeys(prefix)) {
    const raw = read(key);
    if (isSavedWidget(raw)) {
      widgets.push(restore(key, raw));
      continue;
    }

    const problem = unavailableWidget(key, raw);
    if (problem) incompatible.push(problem);
  }

  return { widgets: widgets.sort((a, b) => a.created - b.created), incompatible };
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

// Concurrent edits can change fields the current editor doesn't understand.
// Only a selection change or a format stamp is safe to ignore on write.
function widgetContent({ name, created, document, ...extensions }: SavedWidget) {
  const { id: _selection, project, ...fields } = document;
  const { schemaVersion: _version, ...settings } = project;
  return JSON.stringify([name, created, extensions, fields, settings]);
}

function sameWidget(a: unknown, b: unknown) {
  if (a === b) return true;
  if (!isSavedWidget(a) || !isSavedWidget(b)) return JSON.stringify(a) === JSON.stringify(b);
  return widgetContent(a) === widgetContent(b);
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
    const header = key !== start && isSavedWidget(expected) ? expected : widgetHeader(widget);
    return widgetWrite(key, expected, stored, savedWidget({ ...header, document }));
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
