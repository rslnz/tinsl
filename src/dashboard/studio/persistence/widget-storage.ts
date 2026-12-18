import { useLayoutEffect, useState } from "react";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { blank, type Project } from "../../../shared/scene/scene.js";
import { isSceneProject } from "../../../shared/scene/validation.js";
import { initialLayout, shapeItem, type WidgetLayout } from "../../../shared/widget/layout.js";
import { isRecord } from "../../../shared/widget/schema.js";
import { initialView, type WidgetView } from "../canvas/zoom.js";
import type { DocumentState, WorkspaceHistory } from "../use-history.js";
import { empty, hasUnsavedChanges, read, storedKeys, write } from "./storage.js";

const prefix = "widget:";
export const selectionKey = "selected-widget";

export interface LocalWidget {
  id: string;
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
    id,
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

export function createWidget(name: string, size: Video, project: Project = empty): LocalWidget {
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

export function loadWidgets(): LocalWidget[] {
  const widgets: LocalWidget[] = [];

  for (const key of storedKeys(prefix)) {
    const value = read(key);
    if (isSavedWidget(value)) widgets.push(restore(key, value));
  }

  return widgets.sort((a, b) => a.created - b.created);
}

export function selectedIndex(list: LocalWidget[]) {
  const selected = read(selectionKey);

  return Math.max(
    0,
    list.findIndex((widget) => widget.id === selected),
  );
}

export function rememberSelection(widget?: LocalWidget) {
  void write(selectionKey, widget?.id ?? null);
}

export function useWidgetSave(widget?: LocalWidget) {
  const document = widget?.history.last;
  const [issue, report] = useState(() => !!widget && hasUnsavedChanges(widget.id));

  useLayoutEffect(() => {
    if (!widget || !document) return;

    const { id, name, created } = widget;
    const saved = read(id);
    if (isRecord(saved) && saved.document === document && saved.name === name) return;

    let active = true;
    void write(id, { name, created, document } satisfies SavedWidget).then((ok) => {
      if (active) report(!ok);
    });

    return () => {
      active = false;
    };
  }, [widget, document]);

  return issue;
}
