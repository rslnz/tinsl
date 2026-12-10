import {
  type AtmosphereWidget,
  type CanvasLayer,
  createAtmosphereLayer,
  type DecorEffect,
  type DecorTrack,
  type EditorAppState,
  type EffectParams,
  type EffectType,
  GARLAND_ALL_KEYS,
  GARLAND_STYLE_KEYS,
  isDecorTrack,
  type StageSize,
  shortId,
} from "../../shared/index.js";
import { readEditorProject, selectedWidget } from "./editor-project.js";
import {
  editWidgetList,
  type RemovedWidget,
  restoreRemovedWidget,
  updateWidget,
  type WidgetListAction,
  withUniqueWidgetName,
} from "./editor-widgets.js";
import {
  type DropPosition,
  isBottomOrSmoothTrack,
  isVerticalPath,
  loadUiSelection,
  saveUiSelection,
  shiftItemInArray,
  shiftSelectedLayers,
} from "./layer-ops.js";
import { createEffectPreset, createTrackPreset, makeDefaultEditorApp } from "./presets.js";
import { type AssetTarget, appendWidgetAssets } from "./widget-assets.js";
import { recordWidgetEdit, stepWidgetHistory, type WidgetHistory } from "./widget-history.js";

const STORAGE_KEY = "tinsl-editor-v1";
const LEGACY_STORAGE_KEY = "obs-widgets-v2";

export interface EditorStoreState {
  app: EditorAppState;
  selectedLayerIds: string[];
  clipboards: Partial<Record<EffectType, EffectParams>>;
  layerClipboard: CanvasLayer[];
  widgetHistory: Map<string, WidgetHistory>;
  removedWidgets: RemovedWidget[];
}

export type PasteScope =
  | "all"
  | "style"
  | "bulbs"
  | "palette"
  | "wire"
  | "curtain"
  | "blink"
  | "winterShape"
  | "winterColor";

export const PASTE_SCOPE_KEYS: Record<PasteScope, readonly (keyof EffectParams)[]> = {
  all: GARLAND_ALL_KEYS,
  style: GARLAND_STYLE_KEYS,
  bulbs: ["kind", "bulbShapes", "assets", "poolOrder", "shapeMode", "size", "itemCount"],
  palette: ["colors", "colorMode"],
  wire: ["sag", "spansCount", "wireStyle", "wireShape", "wireColor", "wireOpacity"],
  curtain: ["fringePct", "fringeBulbs", "fringeMix", "fringeAlign"],
  blink: [
    "glow",
    "blinkMode",
    "blinkSmooth",
    "blinkDuty",
    "blinkDir",
    "blinkAngle",
    "blinkTarget",
    "cycles",
    "depth",
  ],
  winterShape: ["size", "overhang", "itemCount", "sparkle", "jitter"],
  winterColor: ["colors", "seed"],
};

function resolveInitialSelection(app: EditorAppState, readLegacy = false) {
  const config = selectedWidget(app).config;
  const tracks = config.layers;
  const persisted = loadUiSelection(app.activeWidgetId, tracks, readLegacy);
  const firstTrack = tracks[tracks.length - 1];
  return {
    selectedLayerIds:
      persisted && persisted.selectedTrackIds.length > 0
        ? persisted.selectedTrackIds
        : firstTrack
          ? [firstTrack.id]
          : [],
  };
}

export function loadInitialStoreState(): EditorStoreState {
  let app = makeDefaultEditorApp();
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      app = readEditorProject(parsed) ?? app;
    }
  } catch {
    // Fall back to clean default state
  }

  return {
    app,
    ...resolveInitialSelection(app, true),
    clipboards: {},
    layerClipboard: [],
    widgetHistory: new Map(),
    removedWidgets: [],
  };
}

export function persistAppState(app: EditorAppState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(app));
    return true;
  } catch {
    return false;
  }
}

export type EditorAction =
  | WidgetListAction
  | { type: "restoreDeletedWidget" }
  | {
      type: "appendWidgetAssets";
      widgetId: string;
      ids: readonly string[];
      target: AssetTarget;
    }
  | { type: "selectWidget"; id: string }
  | { type: "setSize"; size: StageSize; record?: boolean }
  | { type: "setAllowOverflow"; allowOverflow: boolean }
  | { type: "selectTrack"; trackId: string; multi?: boolean }
  | { type: "selectTracks"; trackIds: readonly string[]; additive?: boolean }
  | { type: "clearSelection" }
  | { type: "addTrack"; preset: "line" }
  | { type: "addAtmosphere" }
  | { type: "updateLayer"; id: string; patch: Pick<Partial<CanvasLayer>, "name" | "visible"> }
  | { type: "updateTrack"; trackId: string; patch: Partial<DecorTrack>; record?: boolean }
  | {
      type: "batchUpdateTracks";
      updates: readonly { trackId: string; patch: Partial<DecorTrack> }[];
      record?: boolean;
    }
  | { type: "deleteTrack"; trackId: string }
  | { type: "deleteSelected" }
  | { type: "copySelectedLayers" }
  | { type: "pasteLayers" }
  | { type: "duplicateTrack"; trackId: string }
  | { type: "reorderTracks"; fromId: string; toId: string; position?: DropPosition }
  | { type: "moveTrack"; trackId: string; direction: "up" | "down" }
  | { type: "moveEffectOrder"; trackId: string; effectId: string; direction: "up" | "down" }
  | { type: "moveLayer"; direction: "up" | "down" }
  | {
      type: "addEffect";
      trackId: string;
      trackIds?: readonly string[];
      kind: "lights" | "tinsel" | "cap" | "icicles";
    }
  | {
      type: "updateEffects";
      patch: Partial<EffectParams>;
      record?: boolean;
      effectIds?: readonly string[];
    }
  | { type: "deleteEffectsByIds"; effectIds: readonly string[] }
  | { type: "duplicateEffect"; trackId: string; effectId: string }
  | { type: "toggleEffectsVisible"; effectIds: readonly string[] }
  | { type: "renameEffect"; trackId: string; effectId: string; name: string }
  | { type: "copyEffect"; effect: DecorEffect }
  | { type: "pasteEffect"; scope: PasteScope; effectIds?: readonly string[] }
  | { type: "updateAtmosphere"; id: string; patch: Partial<AtmosphereWidget>; record?: boolean }
  | { type: "undo" }
  | { type: "redo" };

function saveWidgetHistory(
  histories: EditorStoreState["widgetHistory"],
  widgetId: string,
  history: WidgetHistory,
): EditorStoreState["widgetHistory"] {
  if (histories.get(widgetId) === history) return histories;
  if (!histories.has(widgetId) && !history.undo.length && !history.redo.length && !history.pending)
    return histories;

  return new Map(histories).set(widgetId, history);
}

function withSelection(
  state: EditorStoreState,
  next: Pick<EditorStoreState, "selectedLayerIds">,
): EditorStoreState {
  return { ...state, ...next };
}

function withApp(
  state: EditorStoreState,
  nextApp: EditorAppState,
  record = true,
  extra?: Partial<EditorStoreState>,
  widgetId = state.app.activeWidgetId,
): EditorStoreState {
  const before = state.app.widgets.find((widget) => widget.id === widgetId);
  const after = nextApp.widgets.find((widget) => widget.id === widgetId);
  if (!before || !after) return state;

  const entry = recordWidgetEdit(state.widgetHistory.get(widgetId), before, after, record);
  return {
    ...state,
    ...extra,
    app: nextApp,
    widgetHistory: saveWidgetHistory(state.widgetHistory, widgetId, entry),
  };
}

function switchProjectView(state: EditorStoreState, app: EditorAppState): EditorStoreState {
  if (app.activeWidgetId === state.app.activeWidgetId) return { ...state, app };

  const previous = selectedWidget(state.app);
  const history = recordWidgetEdit(state.widgetHistory.get(previous.id), previous, previous, true);

  return {
    ...state,
    app,
    ...resolveInitialSelection(app),
    widgetHistory: saveWidgetHistory(state.widgetHistory, previous.id, history),
  };
}

function updateLayers(
  app: EditorAppState,
  update: (layers: CanvasLayer[]) => CanvasLayer[],
): EditorAppState {
  return updateWidget(app, app.activeWidgetId, (widget) => ({
    ...widget,
    config: { ...widget.config, layers: update(widget.config.layers) },
  }));
}

function mapTracks(app: EditorAppState, map: (track: DecorTrack) => DecorTrack): EditorAppState {
  return updateLayers(app, (layers) =>
    layers.map((layer) => (isDecorTrack(layer) ? map(layer) : layer)),
  );
}

function mapEffectIds(
  app: EditorAppState,
  effectIds: readonly string[],
  mapper: (eff: DecorEffect) => DecorEffect,
): EditorAppState {
  const idSet = new Set(effectIds);
  if (idSet.size === 0) return app;
  return mapTracks(app, (t) => ({
    ...t,
    effects: t.effects.map((e) => (idSet.has(e.id) ? mapper(e) : e)),
  }));
}

function offsetTrackPoints(track: DecorTrack, dx: number, dy: number): DecorTrack {
  if (track.kind !== "path" || !track.points?.length) return track;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of track.points) {
    minX = Math.min(minX, pt[0]);
    maxX = Math.max(maxX, pt[0]);
    minY = Math.min(minY, pt[1]);
    maxY = Math.max(maxY, pt[1]);
  }

  const stepX = maxX + dx <= 1 ? dx : minX - dx >= 0 ? -dx : 0;
  const stepY = maxY + dy <= 1 ? dy : minY - dy >= 0 ? -dy : 0;
  return {
    ...track,
    points: track.points.map((pt) => {
      const nx = Number(Math.max(0, Math.min(1, pt[0] + stepX)).toFixed(4));
      const ny = Number(Math.max(0, Math.min(1, pt[1] + stepY)).toFixed(4));
      return pt[2] ? [nx, ny, pt[2]] : [nx, ny];
    }),
  };
}

function copySelectedLayersState(state: EditorStoreState): EditorStoreState {
  const selected = new Set(state.selectedLayerIds);
  const layers = selectedWidget(state.app).config.layers;
  const copied = layers.filter((layer) => selected.has(layer.id));

  return copied.length > 0 ? { ...state, layerClipboard: structuredClone(copied) } : state;
}

function cloneLayer(layer: CanvasLayer): CanvasLayer {
  const copy = structuredClone(layer);
  if (!isDecorTrack(copy)) return { ...copy, id: shortId("a") };

  return {
    ...copy,
    id: shortId("t"),
    effects: copy.effects.map((effect) => ({ ...effect, id: shortId("e") })),
  };
}

function pasteLayersState(state: EditorStoreState): EditorStoreState {
  if (state.layerClipboard.length === 0) return state;

  const pasted = state.layerClipboard.map((layer) => {
    const copy = cloneLayer(layer);
    return isDecorTrack(copy) ? offsetTrackPoints(copy, 0.02, 0.02) : copy;
  });
  const nextApp = updateLayers(state.app, (layers) => [...layers, ...pasted]);
  return withApp(state, nextApp, true, {
    selectedLayerIds: pasted.map((layer) => layer.id),
    layerClipboard: pasted,
  });
}

function duplicateTrackState(state: EditorStoreState, trackId: string): EditorStoreState {
  const src = selectedWidget(state.app).config.layers.find((layer) => layer.id === trackId);
  if (!src) return state;

  const copy = cloneLayer(src);
  const fallback = isDecorTrack(copy) ? (copy.kind === "edges" ? "Frame" : "Line") : "Atmosphere";
  copy.name = `${copy.name || fallback} Copy`;

  const nextApp = updateLayers(state.app, (layers) => [...layers, copy]);
  return withApp(state, nextApp, true, {
    selectedLayerIds: [copy.id],
  });
}

function reorderTrackState(
  state: EditorStoreState,
  fromId: string,
  toId: string,
  position: DropPosition = "before",
): EditorStoreState {
  if (fromId === toId) return state;
  const tracks = [...selectedWidget(state.app).config.layers];
  const fromIdx = tracks.findIndex((t) => t.id === fromId);
  if (fromIdx < 0) return state;
  const [moved] = tracks.splice(fromIdx, 1);
  if (!moved) return state;
  const toIdx = tracks.findIndex((t) => t.id === toId);
  if (toIdx < 0) return state;
  // List is rendered in reverse z-order: visual "before" is higher array index (toIdx + 1)
  const insertAt = position === "before" ? toIdx + 1 : toIdx;
  tracks.splice(insertAt, 0, moved);
  return withApp(
    state,
    updateLayers(state.app, () => tracks),
    true,
  );
}

function deleteSelectedState(state: EditorStoreState): EditorStoreState {
  if (state.selectedLayerIds.length === 0) return state;
  const trackSet = new Set(state.selectedLayerIds);
  const nextTracks = selectedWidget(state.app).config.layers.filter((t) => !trackSet.has(t.id));
  const fallback = nextTracks[nextTracks.length - 1];
  return withApp(
    state,
    updateLayers(state.app, () => nextTracks),
    true,
    {
      selectedLayerIds: fallback ? [fallback.id] : [],
    },
  );
}

function addTrackPresetState(state: EditorStoreState, preset: "line"): EditorStoreState {
  const created = createTrackPreset(
    preset,
    selectedWidget(state.app).size,
    selectedWidget(state.app).config.layers.filter(isDecorTrack),
  );
  const nextApp = updateLayers(state.app, (layers) => [...layers, ...created.tracks]);
  return withApp(state, nextApp, true, {
    selectedLayerIds: created.tracks.map((t) => t.id),
  });
}

function handleLayerEdits(state: EditorStoreState, action: EditorAction): EditorStoreState | null {
  if (action.type === "addAtmosphere") {
    const layer = createAtmosphereLayer(shortId("a"));
    const app = updateLayers(state.app, (layers) => [...layers, layer]);
    return withApp(state, app, true, { selectedLayerIds: [layer.id] });
  }

  if (action.type === "updateLayer") {
    const app = updateLayers(state.app, (layers) =>
      layers.map((layer) => (layer.id === action.id ? { ...layer, ...action.patch } : layer)),
    );
    return withApp(state, app);
  }

  if (action.type === "updateAtmosphere") {
    const next = updateLayers(state.app, (layers) =>
      layers.map((layer) =>
        layer.id === action.id && !isDecorTrack(layer) ? { ...layer, ...action.patch } : layer,
      ),
    );
    return withApp(state, next, action.record ?? true);
  }

  return null;
}

function handleTrackActions(
  state: EditorStoreState,
  action: EditorAction,
): EditorStoreState | null {
  if (action.type === "addTrack") return addTrackPresetState(state, action.preset);
  if (action.type === "updateTrack") {
    const nextApp = mapTracks(state.app, (t) =>
      t.id === action.trackId ? { ...t, ...action.patch } : t,
    );
    return withApp(state, nextApp, action.record ?? true);
  }

  if (action.type === "batchUpdateTracks") {
    const patchMap = new Map(action.updates.map((u) => [u.trackId, u.patch]));
    const nextApp = mapTracks(state.app, (t) => {
      const patch = patchMap.get(t.id);
      return patch ? { ...t, ...patch } : t;
    });
    return withApp(state, nextApp, action.record ?? true);
  }

  if (action.type === "deleteTrack") {
    const nextTracks = selectedWidget(state.app).config.layers.filter(
      (t) => t.id !== action.trackId,
    );
    const fallback = nextTracks[nextTracks.length - 1];
    return withApp(
      state,
      updateLayers(state.app, () => nextTracks),
      true,
      {
        selectedLayerIds: fallback ? [fallback.id] : [],
      },
    );
  }

  if (action.type === "deleteSelected") return deleteSelectedState(state);
  if (action.type === "copySelectedLayers") return copySelectedLayersState(state);
  if (action.type === "pasteLayers") return pasteLayersState(state);
  if (action.type === "duplicateTrack") return duplicateTrackState(state, action.trackId);
  if (action.type === "reorderTracks") {
    return reorderTrackState(state, action.fromId, action.toId, action.position);
  }

  if (action.type === "moveTrack") {
    const idx = selectedWidget(state.app).config.layers.findIndex((t) => t.id === action.trackId);
    const nextTracks = shiftItemInArray(
      selectedWidget(state.app).config.layers,
      idx,
      action.direction,
    );
    return withApp(
      state,
      updateLayers(state.app, () => nextTracks),
      true,
    );
  }

  if (action.type === "moveLayer") {
    const nextTracks = shiftSelectedLayers(
      selectedWidget(state.app).config.layers,
      state.selectedLayerIds,
      action.direction,
    );
    return withApp(
      state,
      updateLayers(state.app, () => nextTracks),
      true,
    );
  }

  return null;
}

function duplicateEffectState(
  state: EditorStoreState,
  trackId: string,
  effectId: string,
): EditorStoreState {
  const track = selectedWidget(state.app)
    .config.layers.filter(isDecorTrack)
    .find((t) => t.id === trackId);
  const src = track?.effects.find((e) => e.id === effectId);
  if (!src) return state;
  const copy: DecorEffect = { ...structuredClone(src), id: shortId("e") };
  const nextApp = mapTracks(state.app, (t) =>
    t.id === trackId ? { ...t, effects: [...t.effects, copy] } : t,
  );
  return withApp(state, nextApp, true);
}

function pasteEffectState(
  state: EditorStoreState,
  scope: PasteScope,
  targetIds?: readonly string[],
): EditorStoreState {
  if (!targetIds || targetIds.length === 0) return state;
  const nextApp = mapEffectIds(state.app, targetIds, (e) => {
    const src = state.clipboards[e.type] as Record<string, unknown> | undefined;
    if (!src) return e;
    const keys =
      scope === "all" && (e.type === "cap" || e.type === "icicles")
        ? [...PASTE_SCOPE_KEYS.winterShape, ...PASTE_SCOPE_KEYS.winterColor]
        : PASTE_SCOPE_KEYS[scope];
    const patch: Partial<EffectParams> = {};
    for (const k of keys) {
      if (src[k] !== undefined) {
        (patch as Record<string, unknown>)[k] = structuredClone(src[k]);
      }
    }

    return { ...e, ...patch };
  });
  return withApp(state, nextApp, true);
}

function handleEffectEditActions(
  state: EditorStoreState,
  action: EditorAction,
): EditorStoreState | null {
  if (action.type === "updateEffects") {
    if (!action.effectIds || action.effectIds.length === 0) return state;
    const nextApp = mapEffectIds(state.app, action.effectIds, (e) => ({ ...e, ...action.patch }));
    return withApp(state, nextApp, action.record ?? true);
  }

  if (action.type === "toggleEffectsVisible") {
    const idSet = new Set(action.effectIds);
    const matched = selectedWidget(state.app)
      .config.layers.filter(isDecorTrack)
      .flatMap((t) => t.effects)
      .filter((e) => idSet.has(e.id));
    if (matched.length === 0) return state;
    const nextVisible = matched.some((e) => e.visible === false);
    const nextApp = mapEffectIds(state.app, action.effectIds, (e) => ({
      ...e,
      visible: nextVisible,
    }));
    return withApp(state, nextApp, true);
  }

  if (action.type === "deleteEffectsByIds") {
    const idSet = new Set(action.effectIds);
    const nextApp = mapTracks(state.app, (t) => ({
      ...t,
      effects: t.effects.filter((e) => !idSet.has(e.id)),
    }));
    return withApp(state, nextApp, true);
  }

  if (action.type === "copyEffect") {
    const {
      id: _id,
      type: effType,
      sideOverrides: _ov,
      ...params
    } = structuredClone(action.effect);
    return { ...state, clipboards: { ...state.clipboards, [effType]: params } };
  }

  if (action.type === "pasteEffect") return pasteEffectState(state, action.scope, action.effectIds);
  return null;
}

function handleEffectListActions(
  state: EditorStoreState,
  action: EditorAction,
): EditorStoreState | null {
  if (action.type === "addEffect") {
    const targetIds = new Set(
      action.trackIds && action.trackIds.length > 0 ? action.trackIds : [action.trackId],
    );
    const template = createEffectPreset(action.kind);
    const addedEffectIds: string[] = [];
    const nextApp = mapTracks(state.app, (t) => {
      if (!targetIds.has(t.id)) return t;
      if ((action.kind === "cap" || action.kind === "icicles") && isVerticalPath(t)) {
        return t;
      }

      const eff: DecorEffect = { ...structuredClone(template), id: shortId("e") };
      if (action.kind === "lights" && isBottomOrSmoothTrack(t)) {
        eff.sag = 0;
      }

      addedEffectIds.push(eff.id);
      return { ...t, effects: [...t.effects, eff] };
    });
    if (addedEffectIds.length === 0) return state;
    return withApp(state, nextApp, true);
  }

  if (action.type === "moveEffectOrder") {
    const nextApp = mapTracks(state.app, (t) => {
      if (t.id !== action.trackId) return t;
      const idx = t.effects.findIndex((e) => e.id === action.effectId);
      return { ...t, effects: shiftItemInArray(t.effects, idx, action.direction) };
    });
    return withApp(state, nextApp, true);
  }

  if (action.type === "duplicateEffect") {
    return duplicateEffectState(state, action.trackId, action.effectId);
  }

  if (action.type === "renameEffect") {
    const trimmed = action.name.trim();
    const nextApp = mapTracks(state.app, (t) =>
      t.id === action.trackId
        ? {
            ...t,
            effects: t.effects.map((e) =>
              e.id === action.effectId ? { ...e, name: trimmed || undefined } : e,
            ),
          }
        : t,
    );
    return withApp(state, nextApp, true);
  }

  return null;
}

function handleHistoryActions(
  state: EditorStoreState,
  action: EditorAction,
): EditorStoreState | null {
  if (action.type !== "undo" && action.type !== "redo") return null;

  const widget = selectedWidget(state.app);
  const result = stepWidgetHistory(state.widgetHistory.get(widget.id), widget, action.type);
  if (!result) return state;

  const app = updateWidget(state.app, widget.id, () =>
    withUniqueWidgetName(state.app, result.widget),
  );
  const config = result.widget.config;
  const trackIds = new Set(config.layers.map(({ id }) => id));
  return {
    ...state,
    app,
    selectedLayerIds: state.selectedLayerIds.filter((id) => trackIds.has(id)),
    widgetHistory: saveWidgetHistory(state.widgetHistory, widget.id, result.history),
  };
}

function handleWidgetListActions(
  state: EditorStoreState,
  action: WidgetListAction,
): EditorStoreState {
  const { app } = state;
  const next = editWidgetList(app, action);
  if (next === app) return state;
  if (action.type === "renameWidget") return withApp(state, next, true, undefined, action.id);

  const updated = switchProjectView(state, next);
  if (action.type !== "deleteWidget") return updated;

  const index = app.widgets.findIndex(({ id }) => id === action.id);
  const widget = app.widgets[index];
  return widget
    ? { ...updated, removedWidgets: [...state.removedWidgets, { widget, index }] }
    : updated;
}

function restoreLastDeleted(state: EditorStoreState): EditorStoreState {
  const removed = state.removedWidgets.at(-1);
  if (!removed) return state;

  const app = restoreRemovedWidget(state.app, removed);
  if (app === state.app) return state;

  return { ...switchProjectView(state, app), removedWidgets: state.removedWidgets.slice(0, -1) };
}

function toggleSelectionId(list: readonly string[], id: string, multi: boolean): string[] {
  if (!multi) return [id];
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

function handleWidgetActions(
  state: EditorStoreState,
  action: EditorAction,
): EditorStoreState | null {
  const { app } = state;
  switch (action.type) {
    case "addWidget":
    case "duplicateWidget":
    case "renameWidget":
    case "deleteWidget":
      return handleWidgetListActions(state, action);
    case "restoreDeletedWidget":
      return restoreLastDeleted(state);
    case "selectWidget": {
      if (!app.widgets.some(({ id }) => id === action.id) || app.activeWidgetId === action.id)
        return state;

      return switchProjectView(state, { ...app, activeWidgetId: action.id });
    }

    case "setSize":
      return withApp(
        state,
        updateWidget(app, app.activeWidgetId, (widget) => ({ ...widget, size: action.size })),
        action.record ?? true,
      );
    case "setAllowOverflow":
      return withApp(
        state,
        updateWidget(app, app.activeWidgetId, (widget) => ({
          ...widget,
          allowOverflow: action.allowOverflow,
        })),
      );
    case "appendWidgetAssets": {
      const next = updateWidget(app, action.widgetId, (widget) =>
        appendWidgetAssets(widget, action.ids, action.target),
      );
      return next === app ? state : withApp(state, next, true, undefined, action.widgetId);
    }

    default:
      return null;
  }
}

function handleViewActions(state: EditorStoreState, action: EditorAction): EditorStoreState | null {
  if (action.type === "selectTrack") {
    return withSelection(state, {
      selectedLayerIds: toggleSelectionId(
        state.selectedLayerIds,
        action.trackId,
        Boolean(action.multi),
      ),
    });
  }

  if (action.type === "selectTracks") {
    const nextIds = action.additive
      ? Array.from(new Set([...state.selectedLayerIds, ...action.trackIds]))
      : [...action.trackIds];
    return withSelection(state, {
      selectedLayerIds: nextIds,
    });
  }

  if (action.type === "clearSelection") {
    return withSelection(state, {
      selectedLayerIds: [],
    });
  }

  return null;
}

export function editorReducer(state: EditorStoreState, action: EditorAction): EditorStoreState {
  const next =
    handleWidgetActions(state, action) ??
    handleViewActions(state, action) ??
    handleLayerEdits(state, action) ??
    handleTrackActions(state, action) ??
    handleEffectListActions(state, action) ??
    handleEffectEditActions(state, action) ??
    handleHistoryActions(state, action) ??
    state;
  if (
    next.selectedLayerIds !== state.selectedLayerIds ||
    next.app.activeWidgetId !== state.app.activeWidgetId
  ) {
    saveUiSelection(next.app.activeWidgetId, { selectedTrackIds: next.selectedLayerIds });
  }

  return next;
}
