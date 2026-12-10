import {
  type AtmosphereWidget,
  type DecorEffect,
  type DecorTrack,
  type DecorWidget,
  type EditorAppState,
  type EffectParams,
  type EffectType,
  GARLAND_ALL_KEYS,
  GARLAND_STYLE_KEYS,
  type StageSize,
  shortId,
} from "@tinsl/shared";
import { decorConfig, readEditorProject, snowConfig, widgetOfKind } from "./editor-project.js";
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

const STORAGE_KEY = "tinsl-editor-v1";
const LEGACY_STORAGE_KEY = "obs-widgets-v2";
const MAX_HISTORY = 40;

export interface EditorStoreState {
  app: EditorAppState;
  selectedTrackIds: string[];
  clipboards: Partial<Record<EffectType, EffectParams>>;
  trackClipboard: DecorTrack[];
  undoStack: string[];
  redoStack: string[];
  pendingUndoSnap: string | null;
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

function resolveInitialSelection(app: EditorAppState) {
  const tracks = decorConfig(app).tracks;
  const persisted = loadUiSelection(tracks);
  const firstTrack = tracks[tracks.length - 1];
  return {
    selectedTrackIds:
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
    ...resolveInitialSelection(app),
    clipboards: {},
    trackClipboard: [],
    undoStack: [],
    redoStack: [],
    pendingUndoSnap: null,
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
  | { type: "selectWidget"; id: string }
  | { type: "setSize"; size: StageSize; record?: boolean }
  | { type: "setAllowOverflow"; allowOverflow: boolean }
  | { type: "selectTrack"; trackId: string; multi?: boolean }
  | { type: "selectTracks"; trackIds: readonly string[]; additive?: boolean }
  | { type: "clearSelection" }
  | { type: "addTrack"; preset: "line" }
  | { type: "updateTrack"; trackId: string; patch: Partial<DecorTrack>; record?: boolean }
  | {
      type: "batchUpdateTracks";
      updates: readonly { trackId: string; patch: Partial<DecorTrack> }[];
      record?: boolean;
    }
  | { type: "deleteTrack"; trackId: string }
  | { type: "deleteSelected" }
  | { type: "copySelectedTracks" }
  | { type: "pasteTracks" }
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
  | { type: "updateAtmosphere"; patch: Partial<AtmosphereWidget>; record?: boolean }
  | { type: "undo" }
  | { type: "redo" };

interface HistorySelection {
  selectedTrackIds: string[];
}

interface HistoryEntry {
  app: EditorAppState;
  selection: HistorySelection;
}

function snapshotState(state: Pick<EditorStoreState, "app" | "selectedTrackIds">): string {
  const entry: HistoryEntry = {
    app: state.app,
    selection: {
      selectedTrackIds: state.selectedTrackIds,
    },
  };
  return JSON.stringify(entry);
}

function withSelection(state: EditorStoreState, next: Partial<HistorySelection>): EditorStoreState {
  const candidate = { ...state, ...next };
  const prevSnap = snapshotState(state);
  const nextSnap = snapshotState(candidate);
  if (prevSnap === nextSnap) return state;
  return {
    ...candidate,
    undoStack: [...state.undoStack, prevSnap].slice(-MAX_HISTORY),
    redoStack: [],
    pendingUndoSnap: null,
  };
}

function withApp(
  state: EditorStoreState,
  nextApp: EditorAppState,
  record = true,
  extra?: Partial<EditorStoreState>,
): EditorStoreState {
  const prevSnap = snapshotState(state);
  const candidate = { ...state, ...extra, app: nextApp };
  const nextSnap = snapshotState(candidate);
  let undoStack = state.undoStack;
  let redoStack = state.redoStack;
  let pendingUndoSnap = state.pendingUndoSnap;

  if (record) {
    // Record the pre-drag/pre-scrub baseline snapshot so Undo reverts the whole gesture
    const baseSnap = pendingUndoSnap ?? prevSnap;
    if (baseSnap !== nextSnap) {
      undoStack = [...state.undoStack, baseSnap].slice(-MAX_HISTORY);
      redoStack = [];
    }

    pendingUndoSnap = null;
  } else if (prevSnap !== nextSnap && pendingUndoSnap === null) {
    pendingUndoSnap = prevSnap;
  }

  return { ...candidate, undoStack, redoStack, pendingUndoSnap };
}

function updateDecor(
  app: EditorAppState,
  updater: (decor: DecorWidget) => DecorWidget,
): EditorAppState {
  return {
    ...app,
    widgets: app.widgets.map((widget) =>
      widget.id === widgetOfKind(app, "decor").id && widget.config.type === "decor"
        ? { ...widget, config: updater(widget.config) }
        : widget,
    ),
  };
}

function updateDecorTracks(
  app: EditorAppState,
  updater: (tracks: DecorTrack[]) => DecorTrack[],
): EditorAppState {
  return updateDecor(app, (decor) => ({ ...decor, tracks: updater(decor.tracks) }));
}

function mapEffectIds(
  app: EditorAppState,
  effectIds: readonly string[],
  mapper: (eff: DecorEffect) => DecorEffect,
): EditorAppState {
  const idSet = new Set(effectIds);
  if (idSet.size === 0) return app;
  return updateDecorTracks(app, (tracks) =>
    tracks.map((t) => ({
      ...t,
      effects: t.effects.map((e) => (idSet.has(e.id) ? mapper(e) : e)),
    })),
  );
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

function copySelectedTracksState(state: EditorStoreState): EditorStoreState {
  const selSet = new Set(state.selectedTrackIds);
  const copied = decorConfig(state.app)
    .tracks.filter((t) => selSet.has(t.id))
    .map((t) => structuredClone(t));
  return copied.length > 0 ? { ...state, trackClipboard: copied } : state;
}

function pasteTracksState(state: EditorStoreState): EditorStoreState {
  if (state.trackClipboard.length === 0) return state;
  const pasted = state.trackClipboard.map((src) => {
    const cloned = offsetTrackPoints(structuredClone(src), 0.02, 0.02);
    cloned.id = shortId("t");
    cloned.effects = cloned.effects.map((e) => ({ ...e, id: shortId("e") }));
    return cloned;
  });
  const nextApp = updateDecorTracks(state.app, (tracks) => [...tracks, ...pasted]);
  return withApp(state, nextApp, true, {
    selectedTrackIds: pasted.map((t) => t.id),
    trackClipboard: pasted.map((t) => structuredClone(t)),
  });
}

function duplicateTrackState(state: EditorStoreState, trackId: string): EditorStoreState {
  const src = decorConfig(state.app).tracks.find((t) => t.id === trackId);
  if (!src) return state;
  const copy: DecorTrack = structuredClone(src);
  copy.id = shortId("t");
  copy.name = `${src.name || "Line"} Copy`;
  copy.effects = copy.effects.map((e) => ({ ...e, id: shortId("e") }));
  const nextApp = updateDecorTracks(state.app, (tracks) => [...tracks, copy]);
  return withApp(state, nextApp, true, {
    selectedTrackIds: [copy.id],
  });
}

function reorderTrackState(
  state: EditorStoreState,
  fromId: string,
  toId: string,
  position: DropPosition = "before",
): EditorStoreState {
  if (fromId === toId) return state;
  const tracks = [...decorConfig(state.app).tracks];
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
    updateDecorTracks(state.app, () => tracks),
    true,
  );
}

function deleteSelectedState(state: EditorStoreState): EditorStoreState {
  if (state.selectedTrackIds.length === 0) return state;
  const trackSet = new Set(state.selectedTrackIds);
  const nextTracks = decorConfig(state.app).tracks.filter((t) => !trackSet.has(t.id));
  const fallback = nextTracks[nextTracks.length - 1];
  return withApp(
    state,
    updateDecorTracks(state.app, () => nextTracks),
    true,
    {
      selectedTrackIds: fallback ? [fallback.id] : [],
    },
  );
}

function addTrackPresetState(state: EditorStoreState, preset: "line"): EditorStoreState {
  const created = createTrackPreset(preset, state.app.size, decorConfig(state.app).tracks);
  const nextApp = updateDecorTracks(state.app, (tracks) => [...tracks, ...created.tracks]);
  return withApp(state, nextApp, true, {
    selectedTrackIds: created.tracks.map((t) => t.id),
  });
}

function handleTrackActions(
  state: EditorStoreState,
  action: EditorAction,
): EditorStoreState | null {
  if (action.type === "addTrack") return addTrackPresetState(state, action.preset);
  if (action.type === "updateTrack") {
    const nextApp = updateDecorTracks(state.app, (tracks) =>
      tracks.map((t) => (t.id === action.trackId ? { ...t, ...action.patch } : t)),
    );
    return withApp(state, nextApp, action.record ?? true);
  }

  if (action.type === "batchUpdateTracks") {
    const patchMap = new Map(action.updates.map((u) => [u.trackId, u.patch]));
    const nextApp = updateDecorTracks(state.app, (tracks) =>
      tracks.map((t) => {
        const patch = patchMap.get(t.id);
        return patch ? { ...t, ...patch } : t;
      }),
    );
    return withApp(state, nextApp, action.record ?? true);
  }

  if (action.type === "deleteTrack") {
    const nextTracks = decorConfig(state.app).tracks.filter((t) => t.id !== action.trackId);
    const fallback = nextTracks[nextTracks.length - 1];
    return withApp(
      state,
      updateDecorTracks(state.app, () => nextTracks),
      true,
      {
        selectedTrackIds: fallback ? [fallback.id] : [],
      },
    );
  }

  if (action.type === "deleteSelected") return deleteSelectedState(state);
  if (action.type === "copySelectedTracks") return copySelectedTracksState(state);
  if (action.type === "pasteTracks") return pasteTracksState(state);
  if (action.type === "duplicateTrack") return duplicateTrackState(state, action.trackId);
  if (action.type === "reorderTracks") {
    return reorderTrackState(state, action.fromId, action.toId, action.position);
  }

  if (action.type === "moveTrack") {
    const idx = decorConfig(state.app).tracks.findIndex((t) => t.id === action.trackId);
    const nextTracks = shiftItemInArray(decorConfig(state.app).tracks, idx, action.direction);
    return withApp(
      state,
      updateDecorTracks(state.app, () => nextTracks),
      true,
    );
  }

  if (action.type === "moveLayer") {
    const nextTracks = shiftSelectedLayers(
      decorConfig(state.app).tracks,
      state.selectedTrackIds,
      action.direction,
    );
    return withApp(
      state,
      updateDecorTracks(state.app, () => nextTracks),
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
  const track = decorConfig(state.app).tracks.find((t) => t.id === trackId);
  const src = track?.effects.find((e) => e.id === effectId);
  if (!src) return state;
  const copy: DecorEffect = { ...structuredClone(src), id: shortId("e") };
  const nextApp = updateDecorTracks(state.app, (tracks) =>
    tracks.map((t) => (t.id === trackId ? { ...t, effects: [...t.effects, copy] } : t)),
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
    const matched = decorConfig(state.app)
      .tracks.flatMap((t) => t.effects)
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
    const nextApp = updateDecorTracks(state.app, (tracks) =>
      tracks.map((t) => ({ ...t, effects: t.effects.filter((e) => !idSet.has(e.id)) })),
    );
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
    const nextApp = updateDecorTracks(state.app, (tracks) =>
      tracks.map((t) => {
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
      }),
    );
    if (addedEffectIds.length === 0) return state;
    return withApp(state, nextApp, true);
  }

  if (action.type === "moveEffectOrder") {
    const nextApp = updateDecorTracks(state.app, (tracks) =>
      tracks.map((t) => {
        if (t.id !== action.trackId) return t;
        const idx = t.effects.findIndex((e) => e.id === action.effectId);
        return { ...t, effects: shiftItemInArray(t.effects, idx, action.direction) };
      }),
    );
    return withApp(state, nextApp, true);
  }

  if (action.type === "duplicateEffect") {
    return duplicateEffectState(state, action.trackId, action.effectId);
  }

  if (action.type === "renameEffect") {
    const trimmed = action.name.trim();
    const nextApp = updateDecorTracks(state.app, (tracks) =>
      tracks.map((t) =>
        t.id === action.trackId
          ? {
              ...t,
              effects: t.effects.map((e) =>
                e.id === action.effectId ? { ...e, name: trimmed || undefined } : e,
              ),
            }
          : t,
      ),
    );
    return withApp(state, nextApp, true);
  }

  return null;
}

function handleHistoryActions(
  state: EditorStoreState,
  action: EditorAction,
): EditorStoreState | null {
  if (action.type === "undo" && state.undoStack.length > 0) {
    const prev = state.undoStack[state.undoStack.length - 1];
    if (!prev) return state;
    const entry = JSON.parse(prev) as HistoryEntry;

    return {
      ...state,
      app: entry.app,
      ...entry.selection,
      undoStack: state.undoStack.slice(0, -1),
      redoStack: [...state.redoStack, snapshotState(state)].slice(-MAX_HISTORY),
      pendingUndoSnap: null,
    };
  }

  if (action.type === "redo" && state.redoStack.length > 0) {
    const next = state.redoStack[state.redoStack.length - 1];
    if (!next) return state;
    const entry = JSON.parse(next) as HistoryEntry;

    return {
      ...state,
      app: entry.app,
      ...entry.selection,
      undoStack: [...state.undoStack, snapshotState(state)].slice(-MAX_HISTORY),
      redoStack: state.redoStack.slice(0, -1),
      pendingUndoSnap: null,
    };
  }

  return null;
}

function toggleSelectionId(list: readonly string[], id: string, multi: boolean): string[] {
  if (!multi) return [id];
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

function handleViewActions(state: EditorStoreState, action: EditorAction): EditorStoreState | null {
  if (action.type === "selectWidget") {
    if (!state.app.widgets.some(({ id }) => id === action.id)) return state;

    const nextApp = { ...state.app, activeWidgetId: action.id };
    const changedDecor = decorConfig(nextApp) !== decorConfig(state.app);

    return {
      ...state,
      app: nextApp,
      ...(changedDecor ? resolveInitialSelection(nextApp) : {}),
    };
  }

  if (action.type === "setSize") {
    return withApp(state, { ...state.app, size: action.size }, action.record ?? true);
  }

  if (action.type === "setAllowOverflow") {
    return withApp(state, { ...state.app, allowOverflow: action.allowOverflow }, true);
  }

  if (action.type === "selectTrack") {
    return withSelection(state, {
      selectedTrackIds: toggleSelectionId(
        state.selectedTrackIds,
        action.trackId,
        Boolean(action.multi),
      ),
    });
  }

  if (action.type === "selectTracks") {
    const nextIds = action.additive
      ? Array.from(new Set([...state.selectedTrackIds, ...action.trackIds]))
      : [...action.trackIds];
    return withSelection(state, {
      selectedTrackIds: nextIds,
    });
  }

  if (action.type === "clearSelection") {
    return withSelection(state, {
      selectedTrackIds: [],
    });
  }

  if (action.type === "updateAtmosphere") {
    const nextApp: EditorAppState = {
      ...state.app,
      widgets: state.app.widgets.map((widget) =>
        widget.id === widgetOfKind(state.app, "snow").id && widget.config.type === "snow"
          ? { ...widget, config: { ...snowConfig(state.app), ...action.patch } }
          : widget,
      ),
    };
    return withApp(state, nextApp, action.record ?? true);
  }

  return null;
}

export function editorReducer(state: EditorStoreState, action: EditorAction): EditorStoreState {
  const next =
    handleViewActions(state, action) ??
    handleTrackActions(state, action) ??
    handleEffectListActions(state, action) ??
    handleEffectEditActions(state, action) ??
    handleHistoryActions(state, action) ??
    state;
  if (next.selectedTrackIds !== state.selectedTrackIds) {
    saveUiSelection({ selectedTrackIds: next.selectedTrackIds });
  }

  return next;
}
