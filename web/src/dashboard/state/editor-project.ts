import {
  type AtmosphereWidget,
  createEditorWidget,
  type DecorWidget,
  type EditorAppState,
  type EditorWidget,
  isRecord,
  type StageSize,
  type WidgetKind,
} from "@tinsl/shared";

const emptyDecor = createEditorWidget("decor", "");
const emptyAtmosphere = createEditorWidget("snow", "");

export function selectedWidget(app: EditorAppState): EditorWidget {
  const widget = app.widgets.find(({ id }) => id === app.activeWidgetId);
  if (!widget) throw new Error("Selected widget is missing");

  return widget;
}

export function widgetOfKind(app: EditorAppState, kind: WidgetKind): EditorWidget | undefined {
  const active = selectedWidget(app);
  return active.config.type === kind
    ? active
    : app.widgets.find(({ config }) => config.type === kind);
}

export function decorConfig(app: EditorAppState): DecorWidget {
  return (widgetOfKind(app, "decor") ?? emptyDecor).config as DecorWidget;
}

export function snowConfig(app: EditorAppState): AtmosphereWidget {
  return (widgetOfKind(app, "snow") ?? emptyAtmosphere).config as AtmosphereWidget;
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

function readSize(value: unknown): StageSize | undefined {
  if (!isRecord(value)) return;
  const { w, h } = value;

  if (
    typeof w === "number" &&
    Number.isFinite(w) &&
    w > 0 &&
    typeof h === "number" &&
    Number.isFinite(h) &&
    h > 0
  )
    return { w, h };
}

type WidgetSettings = Pick<EditorWidget, "size" | "allowOverflow">;

function readWidget(value: unknown, legacy?: WidgetSettings): EditorWidget | undefined {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    !value.id ||
    typeof value.name !== "string" ||
    (!isDecor(value.config) && !isSnow(value.config))
  )
    return;

  const size = value.size === undefined ? legacy?.size : readSize(value.size);
  if (!size) return;

  return {
    id: value.id,
    name: value.name,
    config: value.config,
    size,
    allowOverflow:
      value.allowOverflow === undefined
        ? (legacy?.allowOverflow ?? false)
        : value.allowOverflow === true,
  };
}

function readWidgets(raw: unknown[], legacy?: WidgetSettings): EditorWidget[] | null {
  const widgets: EditorWidget[] = [];
  const ids = new Set<string>();

  for (const entry of raw) {
    const widget = readWidget(entry, legacy);
    if (!widget || ids.has(widget.id)) return null;

    ids.add(widget.id);
    widgets.push(widget);
  }

  return widgets;
}

export function readEditorProject(value: unknown): EditorAppState | null {
  if (!isRecord(value)) return null;

  const legacySize = readSize(value.size);
  const legacy = legacySize && { size: legacySize, allowOverflow: value.allowOverflow === true };
  const { widgets, activeWidgetId } = value;

  if (Array.isArray(widgets)) {
    const entries = readWidgets(widgets, legacy);
    if (
      !entries ||
      typeof activeWidgetId !== "string" ||
      !entries.some(({ id }) => id === activeWidgetId)
    )
      return null;

    return { widgets: entries, activeWidgetId };
  }

  if (!legacy || !isRecord(widgets) || !isDecor(widgets.decor) || !isSnow(widgets.snow))
    return null;

  return {
    activeWidgetId: value.activeTab === "snow" ? "snow" : "decor",
    widgets: [
      { id: "decor", name: "Decor", config: widgets.decor, ...legacy },
      { id: "snow", name: "Atmosphere", config: widgets.snow, ...legacy },
    ],
  };
}
