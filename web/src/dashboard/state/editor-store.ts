import {
  type AtmosphereWidget,
  type DecorEffect,
  type DecorTrack,
  type EditorAppState,
  type EffectParams,
  type EffectType,
  GARLAND_ALL_KEYS,
  GARLAND_STYLE_KEYS,
  type StageSize,
  shortId,
  type WidgetKind,
} from "@tinsl/shared";
import { createEffectPreset, createTrackPreset, makeDefaultEditorApp } from "./presets.js";

const STORAGE_KEY = "tinsl-editor-v1";
const LEGACY_STORAGE_KEY = "obs-widgets-v2";
const MAX_HISTORY = 40;

export interface EffectClipboard {
  type: EffectType;
  params: EffectParams;
}

export interface EditorStoreState {
  app: EditorAppState;
  selectedTrackIds: string[];
  selectedEffectIds: string[];
  selectedSide: number | null;
  clipboard: EffectClipboard | null;
  undoStack: string[];
  redoStack: string[];
}

export type PasteScope = "all" | "style" | "wire" | "curtain" | "blink";

export const PASTE_SCOPE_KEYS: Record<PasteScope, readonly (keyof EffectParams)[]> = {
  all: GARLAND_ALL_KEYS,
  style: GARLAND_STYLE_KEYS,
  wire: ["sag", "spansCount", "wireStyle", "wireShape", "wireColor", "wireOpacity"],
  curtain: ["fringePct", "fringeBulbs", "fringeMix", "fringeAlign"],
  blink: [
    "blinkMode",
    "blinkSmooth",
    "blinkDuty",
    "blinkDir",
    "blinkAngle",
    "blinkTarget",
    "cycles",
    "depth",
  ],
};

function isValidAppState(val: unknown): val is EditorAppState {
  if (!val || typeof val !== "object") return false;
  const rec = val as Record<string, unknown>;
  const widgets = rec.widgets as Record<string, unknown> | undefined;
  return Boolean(
    (rec.activeTab === "decor" || rec.activeTab === "snow") &&
      rec.size &&
      widgets?.decor &&
      widgets?.snow,
  );
}

export function loadInitialStoreState(): EditorStoreState {
  let app = makeDefaultEditorApp();
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isValidAppState(parsed)) app = parsed;
    }
  } catch {
    // Fall back to clean default state
  }

  const firstTrack = app.widgets.decor.tracks[0];
  const firstEffect = firstTrack?.effects[0];
  return {
    app,
    selectedTrackIds: firstTrack ? [firstTrack.id] : [],
    selectedEffectIds: firstEffect ? [firstEffect.id] : [],
    selectedSide: null,
    clipboard: null,
    undoStack: [],
    redoStack: [],
  };
}

export function persistAppState(app: EditorAppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(app));
  } catch {
    // Ignore storage quota errors
  }
}

export type EditorAction =
  | { type: "setTab"; tab: WidgetKind }
  | { type: "setSize"; size: StageSize; record?: boolean }
  | { type: "selectTrack"; trackId: string; multi?: boolean }
  | { type: "selectEffect"; trackId: string; effectId: string; multi?: boolean }
  | { type: "setSide"; side: number | null }
  | { type: "addTrack"; preset: "line" | "frame" | "circle" }
  | { type: "updateTrack"; trackId: string; patch: Partial<DecorTrack>; record?: boolean }
  | { type: "deleteTrack"; trackId: string }
  | { type: "duplicateTrack"; trackId: string }
  | { type: "reorderTracks"; fromId: string; toId: string }
  | { type: "addEffect"; trackId: string; kind: "lights" | "tinsel" | "cap" | "icicles" }
  | { type: "updateEffects"; patch: Partial<EffectParams>; record?: boolean }
  | { type: "resetSideKey"; key: keyof EffectParams }
  | { type: "resetAllSideOverrides" }
  | { type: "deleteEffect"; trackId: string; effectId: string }
  | { type: "duplicateEffect"; trackId: string; effectId: string }
  | { type: "toggleEffectVisible"; trackId: string; effectId: string }
  | { type: "copyEffect"; effect: DecorEffect }
  | { type: "pasteEffect"; scope: PasteScope }
  | { type: "updateAtmosphere"; patch: Partial<AtmosphereWidget>; record?: boolean }
  | { type: "undo" }
  | { type: "redo" };

function withApp(
  state: EditorStoreState,
  nextApp: EditorAppState,
  record = true,
  extra?: Partial<EditorStoreState>,
): EditorStoreState {
  const prevSnap = JSON.stringify(state.app);
  const nextSnap = JSON.stringify(nextApp);
  let undoStack = state.undoStack;
  let redoStack = state.redoStack;

  if (record && prevSnap !== nextSnap) {
    undoStack = [...state.undoStack, prevSnap].slice(-MAX_HISTORY);
    redoStack = [];
  }

  persistAppState(nextApp);
  return { ...state, ...extra, app: nextApp, undoStack, redoStack };
}

function updateDecorTracks(
  app: EditorAppState,
  updater: (tracks: DecorTrack[]) => DecorTrack[],
): EditorAppState {
  return {
    ...app,
    widgets: {
      ...app.widgets,
      decor: {
        ...app.widgets.decor,
        tracks: updater(app.widgets.decor.tracks),
      },
    },
  };
}

function applyPatchToEffect(
  eff: DecorEffect,
  patch: Partial<EffectParams>,
  side: number | null,
): DecorEffect {
  if (side === null) return { ...eff, ...patch };
  const key = String(side);
  const prevOvs = eff.sideOverrides ?? {};
  return {
    ...eff,
    sideOverrides: {
      ...prevOvs,
      [key]: { ...(prevOvs[key] ?? {}), ...patch },
    },
  };
}

function removeSideKey(eff: DecorEffect, side: number, key: keyof EffectParams): DecorEffect {
  const sKey = String(side);
  const prevSide = eff.sideOverrides?.[sKey];
  if (!prevSide || !(key in prevSide)) return eff;
  const nextSide = { ...prevSide };
  delete nextSide[key];
  const nextOvs = { ...(eff.sideOverrides ?? {}) };
  if (Object.keys(nextSide).length === 0) delete nextOvs[sKey];
  else nextOvs[sKey] = nextSide;
  return { ...eff, sideOverrides: Object.keys(nextOvs).length ? nextOvs : undefined };
}

function mapSelectedEffects(
  state: EditorStoreState,
  mapper: (eff: DecorEffect) => DecorEffect,
): EditorAppState {
  const selectedSet = new Set(state.selectedEffectIds);
  return updateDecorTracks(state.app, (tracks) =>
    tracks.map((t) => ({
      ...t,
      effects: t.effects.map((e) => (selectedSet.has(e.id) ? mapper(e) : e)),
    })),
  );
}

function duplicateTrackState(state: EditorStoreState, trackId: string): EditorStoreState {
  const src = state.app.widgets.decor.tracks.find((t) => t.id === trackId);
  if (!src) return state;
  const copy: DecorTrack = structuredClone(src);
  copy.id = shortId("t");
  copy.name = `${src.name || "Element"} Copy`;
  copy.effects = copy.effects.map((e) => ({ ...e, id: shortId("e") }));
  const nextApp = updateDecorTracks(state.app, (tracks) => [...tracks, copy]);
  return withApp(state, nextApp, true, {
    selectedTrackIds: [copy.id],
    selectedEffectIds: copy.effects[0] ? [copy.effects[0].id] : [],
    selectedSide: null,
  });
}

function reorderTrackState(
  state: EditorStoreState,
  fromId: string,
  toId: string,
): EditorStoreState {
  if (fromId === toId) return state;
  const tracks = [...state.app.widgets.decor.tracks];
  const fromIdx = tracks.findIndex((t) => t.id === fromId);
  const toIdx = tracks.findIndex((t) => t.id === toId);
  if (fromIdx < 0 || toIdx < 0) return state;
  const [moved] = tracks.splice(fromIdx, 1);
  if (moved) tracks.splice(toIdx, 0, moved);
  return withApp(
    state,
    updateDecorTracks(state.app, () => tracks),
    true,
  );
}

function handleTrackActions(
  state: EditorStoreState,
  action: EditorAction,
): EditorStoreState | null {
  if (action.type === "addTrack") {
    const track = createTrackPreset(action.preset);
    const nextApp = updateDecorTracks(state.app, (tracks) => [...tracks, track]);
    return withApp(state, nextApp, true, {
      selectedTrackIds: [track.id],
      selectedEffectIds: track.effects[0] ? [track.effects[0].id] : [],
      selectedSide: null,
    });
  }
  if (action.type === "updateTrack") {
    const nextApp = updateDecorTracks(state.app, (tracks) =>
      tracks.map((t) => (t.id === action.trackId ? { ...t, ...action.patch } : t)),
    );
    return withApp(state, nextApp, action.record ?? true);
  }
  if (action.type === "deleteTrack") {
    const nextTracks = state.app.widgets.decor.tracks.filter((t) => t.id !== action.trackId);
    const fallback = nextTracks[0];
    return withApp(
      state,
      updateDecorTracks(state.app, () => nextTracks),
      true,
      {
        selectedTrackIds: fallback ? [fallback.id] : [],
        selectedEffectIds: fallback?.effects[0] ? [fallback.effects[0].id] : [],
        selectedSide: null,
      },
    );
  }
  if (action.type === "duplicateTrack") return duplicateTrackState(state, action.trackId);
  if (action.type === "reorderTracks") return reorderTrackState(state, action.fromId, action.toId);
  return null;
}

function duplicateEffectState(
  state: EditorStoreState,
  trackId: string,
  effectId: string,
): EditorStoreState {
  const track = state.app.widgets.decor.tracks.find((t) => t.id === trackId);
  const src = track?.effects.find((e) => e.id === effectId);
  if (!src) return state;
  const copy: DecorEffect = { ...structuredClone(src), id: shortId("e") };
  const nextApp = updateDecorTracks(state.app, (tracks) =>
    tracks.map((t) => (t.id === trackId ? { ...t, effects: [...t.effects, copy] } : t)),
  );
  return withApp(state, nextApp, true, {
    selectedTrackIds: [trackId],
    selectedEffectIds: [copy.id],
  });
}

function pasteEffectState(state: EditorStoreState, scope: PasteScope): EditorStoreState {
  if (!state.clipboard) return state;
  const patch: Partial<EffectParams> = {};
  const src = state.clipboard.params as Record<string, unknown>;
  for (const k of PASTE_SCOPE_KEYS[scope]) {
    if (src[k] !== undefined) {
      (patch as Record<string, unknown>)[k] = structuredClone(src[k]);
    }
  }
  const nextApp = mapSelectedEffects(state, (e) =>
    applyPatchToEffect(e, patch, state.selectedSide),
  );
  return withApp(state, nextApp, true);
}

function handleEffectEditActions(
  state: EditorStoreState,
  action: EditorAction,
): EditorStoreState | null {
  if (action.type === "updateEffects") {
    const nextApp = mapSelectedEffects(state, (e) =>
      applyPatchToEffect(e, action.patch, state.selectedSide),
    );
    return withApp(state, nextApp, action.record ?? true);
  }
  if (action.type === "resetSideKey" && state.selectedSide !== null) {
    const side = state.selectedSide;
    return withApp(
      state,
      mapSelectedEffects(state, (e) => removeSideKey(e, side, action.key)),
      true,
    );
  }
  if (action.type === "resetAllSideOverrides") {
    const nextApp = mapSelectedEffects(state, (e) => ({ ...e, sideOverrides: undefined }));
    return withApp(state, nextApp, true, { selectedSide: null });
  }
  if (action.type === "copyEffect") {
    const {
      id: _id,
      type: effType,
      sideOverrides: _ov,
      ...params
    } = structuredClone(action.effect);
    return { ...state, clipboard: { type: effType, params } };
  }
  if (action.type === "pasteEffect") return pasteEffectState(state, action.scope);
  return null;
}

function handleEffectListActions(
  state: EditorStoreState,
  action: EditorAction,
): EditorStoreState | null {
  if (action.type === "addEffect") {
    const eff = createEffectPreset(action.kind);
    const nextApp = updateDecorTracks(state.app, (tracks) =>
      tracks.map((t) => (t.id === action.trackId ? { ...t, effects: [...t.effects, eff] } : t)),
    );
    return withApp(state, nextApp, true, {
      selectedTrackIds: [action.trackId],
      selectedEffectIds: [eff.id],
      selectedSide: null,
    });
  }
  if (action.type === "deleteEffect") {
    const nextApp = updateDecorTracks(state.app, (tracks) =>
      tracks.map((t) =>
        t.id === action.trackId
          ? { ...t, effects: t.effects.filter((e) => e.id !== action.effectId) }
          : t,
      ),
    );
    return withApp(state, nextApp, true, {
      selectedEffectIds: state.selectedEffectIds.filter((id) => id !== action.effectId),
    });
  }
  if (action.type === "duplicateEffect") {
    return duplicateEffectState(state, action.trackId, action.effectId);
  }
  if (action.type === "toggleEffectVisible") {
    const nextApp = updateDecorTracks(state.app, (tracks) =>
      tracks.map((t) =>
        t.id === action.trackId
          ? {
              ...t,
              effects: t.effects.map((e) =>
                e.id === action.effectId ? { ...e, visible: e.visible === false } : e,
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
    const nextApp = JSON.parse(prev) as EditorAppState;
    persistAppState(nextApp);
    return {
      ...state,
      app: nextApp,
      undoStack: state.undoStack.slice(0, -1),
      redoStack: [...state.redoStack, JSON.stringify(state.app)].slice(-MAX_HISTORY),
    };
  }
  if (action.type === "redo" && state.redoStack.length > 0) {
    const next = state.redoStack[state.redoStack.length - 1];
    if (!next) return state;
    const nextApp = JSON.parse(next) as EditorAppState;
    persistAppState(nextApp);
    return {
      ...state,
      app: nextApp,
      undoStack: [...state.undoStack, JSON.stringify(state.app)].slice(-MAX_HISTORY),
      redoStack: state.redoStack.slice(0, -1),
    };
  }
  return null;
}

function toggleSelectionId(list: readonly string[], id: string, multi: boolean): string[] {
  if (!multi) return [id];
  const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  return next.length ? next : [id];
}

function handleViewActions(state: EditorStoreState, action: EditorAction): EditorStoreState | null {
  if (action.type === "setTab") {
    return withApp(state, { ...state.app, activeTab: action.tab }, false);
  }
  if (action.type === "setSize") {
    return withApp(state, { ...state.app, size: action.size }, action.record ?? true);
  }
  if (action.type === "setSide") return { ...state, selectedSide: action.side };
  if (action.type === "selectTrack") {
    return {
      ...state,
      selectedTrackIds: toggleSelectionId(
        state.selectedTrackIds,
        action.trackId,
        Boolean(action.multi),
      ),
      selectedEffectIds: [],
      selectedSide: null,
    };
  }
  if (action.type === "selectEffect") {
    return {
      ...state,
      selectedTrackIds: [action.trackId],
      selectedEffectIds: toggleSelectionId(
        state.selectedEffectIds,
        action.effectId,
        Boolean(action.multi),
      ),
      selectedSide: null,
    };
  }
  if (action.type === "updateAtmosphere") {
    const nextApp: EditorAppState = {
      ...state.app,
      widgets: {
        ...state.app.widgets,
        snow: { ...state.app.widgets.snow, ...action.patch },
      },
    };
    return withApp(state, nextApp, action.record ?? true);
  }
  return null;
}

export function editorReducer(state: EditorStoreState, action: EditorAction): EditorStoreState {
  return (
    handleViewActions(state, action) ??
    handleTrackActions(state, action) ??
    handleEffectListActions(state, action) ??
    handleEffectEditActions(state, action) ??
    handleHistoryActions(state, action) ??
    state
  );
}
