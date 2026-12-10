import {
  createEditorWidget,
  type EditorAppState,
  type EditorWidget,
  type WidgetKind,
} from "@tinsl/shared";

export const MAX_WIDGET_NAME_LENGTH = 48;

export type WidgetListAction =
  | { type: "addWidget"; id: string; kind: WidgetKind }
  | { type: "duplicateWidget"; id: string; sourceId: string }
  | { type: "renameWidget"; id: string; name: string }
  | { type: "deleteWidget"; id: string };

export function updateWidget(
  app: EditorAppState,
  id: string,
  update: (widget: EditorWidget) => EditorWidget,
): EditorAppState {
  const current = app.widgets.find((widget) => widget.id === id);
  if (!current) return app;

  const updated = update(current);
  if (updated === current) return app;

  return { ...app, widgets: app.widgets.map((widget) => (widget.id === id ? updated : widget)) };
}

export function widgetNameTaken(
  widgets: readonly EditorWidget[],
  name: string,
  except?: string,
): boolean {
  const normalized = name.trim().toLowerCase();
  return widgets.some(
    (widget) => widget.id !== except && widget.name.trim().toLowerCase() === normalized,
  );
}

function availableName(widgets: readonly EditorWidget[], base: string, suffix = ""): string {
  let i = 1;
  while (true) {
    const ending = i === 1 ? suffix : `${suffix} ${i}`;
    const name = base.slice(0, MAX_WIDGET_NAME_LENGTH - ending.length).trimEnd() + ending;
    if (!widgetNameTaken(widgets, name)) return name;

    i += 1;
  }
}

function addWidget(app: EditorAppState, widget: EditorWidget): EditorAppState {
  if (!widget.id || app.widgets.some(({ id }) => id === widget.id)) return app;
  return { ...app, activeWidgetId: widget.id, widgets: [...app.widgets, widget] };
}

function removeWidget(app: EditorAppState, id: string): EditorAppState {
  const index = app.widgets.findIndex((widget) => widget.id === id);
  if (index < 0 || app.widgets.length < 2) return app;

  const next = app.widgets[index + 1] ?? app.widgets[index - 1];
  if (!next) return app;

  return {
    ...app,
    activeWidgetId: app.activeWidgetId === id ? next.id : app.activeWidgetId,
    widgets: app.widgets.filter((widget) => widget.id !== id),
  };
}

export interface RemovedWidget {
  widget: EditorWidget;
  index: number;
}

export function withUniqueWidgetName(app: EditorAppState, widget: EditorWidget): EditorWidget {
  return widgetNameTaken(app.widgets, widget.name, widget.id)
    ? { ...widget, name: availableName(app.widgets, widget.name) }
    : widget;
}

export function restoreRemovedWidget(
  app: EditorAppState,
  { widget, index }: RemovedWidget,
): EditorAppState {
  if (app.widgets.some(({ id }) => id === widget.id)) return app;

  const restored = withUniqueWidgetName(app, widget);
  const widgets = [...app.widgets];
  widgets.splice(index, 0, restored);

  return { ...app, widgets, activeWidgetId: restored.id };
}

export function editWidgetList(app: EditorAppState, action: WidgetListAction): EditorAppState {
  switch (action.type) {
    case "addWidget": {
      const widget = createEditorWidget(action.kind, action.id);
      return addWidget(app, { ...widget, name: availableName(app.widgets, widget.name) });
    }

    case "duplicateWidget": {
      const source = app.widgets.find(({ id }) => id === action.sourceId);
      if (!source) return app;

      const clone = structuredClone(source);
      return addWidget(app, {
        ...clone,
        id: action.id,
        name: availableName(app.widgets, source.name, " copy"),
        config: { ...clone.config, id: action.id },
      });
    }

    case "renameWidget": {
      const name = action.name.trim();
      if (
        !name ||
        name.length > MAX_WIDGET_NAME_LENGTH ||
        widgetNameTaken(app.widgets, name, action.id)
      )
        return app;

      return updateWidget(app, action.id, (widget) =>
        widget.name === name ? widget : { ...widget, name },
      );
    }

    case "deleteWidget":
      return removeWidget(app, action.id);
  }
}
