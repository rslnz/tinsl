import {
  type AtmosphereWidget,
  type DecorWidget,
  type EditorAppState,
  type EditorWidget,
  isRecord,
  type WidgetKind,
} from "@tinsl/shared";

export function selectedWidget(app: EditorAppState): EditorWidget {
  const widget = app.widgets.find(({ id }) => id === app.activeWidgetId);
  if (!widget) throw new Error("Selected widget is missing");

  return widget;
}

export function widgetOfKind(app: EditorAppState, kind: WidgetKind): EditorWidget {
  const active = selectedWidget(app);
  const widget =
    active.config.type === kind ? active : app.widgets.find(({ config }) => config.type === kind);
  if (!widget) throw new Error("Widget type is missing");

  return widget;
}

export function decorConfig(app: EditorAppState): DecorWidget {
  return widgetOfKind(app, "decor").config as DecorWidget;
}

export function snowConfig(app: EditorAppState): AtmosphereWidget {
  return widgetOfKind(app, "snow").config as AtmosphereWidget;
}

function isDecor(value: unknown): value is DecorWidget {
  return (
    isRecord(value) &&
    value.type === "decor" &&
    typeof value.id === "string" &&
    Array.isArray(value.tracks)
  );
}

function isSnow(value: unknown): value is AtmosphereWidget {
  return isRecord(value) && value.type === "snow" && typeof value.id === "string";
}

export function readEditorProject(value: unknown): EditorAppState | null {
  if (!isRecord(value) || !isRecord(value.size)) return null;

  const { w, h } = value.size;
  if (
    typeof w !== "number" ||
    !Number.isFinite(w) ||
    w <= 0 ||
    typeof h !== "number" ||
    !Number.isFinite(h) ||
    h <= 0
  )
    return null;

  const settings = { size: { w, h }, allowOverflow: value.allowOverflow === true };
  const { widgets } = value;

  if (Array.isArray(widgets)) {
    const activeWidgetId = value.activeWidgetId;
    const entries = readWidgets(widgets);

    if (
      !entries ||
      typeof activeWidgetId !== "string" ||
      !entries.some(({ id }) => id === activeWidgetId)
    )
      return null;

    return { ...settings, widgets: entries, activeWidgetId };
  }

  if (!isRecord(widgets) || !isDecor(widgets.decor) || !isSnow(widgets.snow)) return null;

  return {
    ...settings,
    activeWidgetId: value.activeTab === "snow" ? "snow" : "decor",
    widgets: [
      { id: "decor", name: "Decor", config: widgets.decor },
      { id: "snow", name: "Atmosphere", config: widgets.snow },
    ],
  };
}

function readWidgets(widgets: unknown[]): EditorWidget[] | null {
  const entries = widgets.filter(
    (widget): widget is EditorWidget =>
      isRecord(widget) &&
      typeof widget.id === "string" &&
      widget.id.length > 0 &&
      typeof widget.name === "string" &&
      (isDecor(widget.config) || isSnow(widget.config)),
  );

  const ids = new Set(entries.map((widget) => widget.id));
  if (entries.length !== widgets.length || ids.size !== widgets.length) return null;
  if (
    !entries.some((widget) => isDecor(widget.config)) ||
    !entries.some((widget) => isSnow(widget.config))
  )
    return null;

  return entries;
}
