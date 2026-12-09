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
  type WidgetKind,
} from "@tinsl/shared";
import {
  addTracksToGroup,
  createGroupFromTracks,
  deleteGroup,
  duplicateGroup,
  pruneEmptyGroups,
  removeTracksFromGroup,
  renameGroup,
  toggleGroupVisible,
  ungroupById,
} from "./group-ops.js";
import {
  type DropPosition,
  isBottomOrSmoothTrack,
  isVerticalPath,
  loadUiSelection,
  moveEffectAcrossTracks,
  saveUiSelection,
  selectEffectsWithTypeGuard,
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
  selectedGroupId: string | null;
  selectedEffectIds: string[];
  selectedSide: number | null;
  clipboards: Partial<Record<EffectType, EffectParams>>;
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

function resolveInitialSelection(app: EditorAppState) {
  const tracks = app.widgets.decor.tracks;
  const groups = app.widgets.decor.groups ?? [];
  const persisted = loadUiSelection(
    tracks,
    groups.map((g) => g.id),
  );
  if (persisted?.selectedGroupId) {
    return {
      selectedGroupId: persisted.selectedGroupId,
      selectedTrackIds: [] as string[],
      selectedEffectIds: [] as string[],
      selectedSide: persisted.selectedSide,
    };
  }
  const firstTrack = tracks[tracks.length - 1];
  return {
    selectedGroupId: null,
    selectedTrackIds:
      persisted && persisted.selectedTrackIds.length > 0
        ? persisted.selectedTrackIds
        : firstTrack
          ? [firstTrack.id]
          : [],
    selectedEffectIds: [],
    selectedSide: persisted?.selectedSide ?? null,
  };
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

  return {
    app,
    ...resolveInitialSelection(app),
    clipboards: {},
    undoStack: [],
    redoStack: [],
    pendingUndoSnap: null,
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
  | { type: "setAllowOverflow"; allowOverflow: boolean }
  | { type: "selectTrack"; trackId: string; multi?: boolean }
  | { type: "selectTracks"; trackIds: readonly string[]; additive?: boolean }
  | { type: "selectGroup"; groupId: string }
  | { type: "selectGroupLines"; groupId: string }
  | { type: "selectEffect"; trackId: string; effectId: string; multi?: boolean }
  | { type: "clearSelection" }
  | { type: "setSide"; side: number | null }
  | { type: "addTrack"; preset: "line" | "frame" | "circle" }
  | { type: "addPresetToGroup"; groupId: string; preset: "line" | "frame" | "circle" }
  | { type: "groupSelected" }
  | { type: "ungroup"; groupId: string }
  | { type: "ungroupSelected" }
  | { type: "addTrackToGroup"; trackId: string; groupId: string }
  | { type: "removeTrackFromGroup"; trackId: string }
  | { type: "toggleGroupVisible"; groupId: string }
  | { type: "deleteGroup"; groupId: string }
  | { type: "duplicateGroup"; groupId: string }
  | { type: "renameGroup"; groupId: string; name: string }
  | { type: "updateTrack"; trackId: string; patch: Partial<DecorTrack>; record?: boolean }
  | {
      type: "batchUpdateTracks";
      updates: readonly { trackId: string; patch: Partial<DecorTrack> }[];
      record?: boolean;
    }
  | { type: "deleteTrack"; trackId: string }
  | { type: "deleteSelected" }
  | { type: "duplicateTrack"; trackId: string }
  | { type: "reorderTracks"; fromId: string; toId: string; position?: DropPosition }
  | { type: "moveTrack"; trackId: string; direction: "up" | "down" }
  | {
      type: "moveEffect";
      fromTrackId: string;
      effectId: string;
      toTrackId: string;
      targetEffectId?: string;
      position?: DropPosition;
    }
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
  | { type: "resetSideKey"; key: keyof EffectParams }
  | { type: "resetSingleSide" }
  | { type: "resetAllSideOverrides" }
  | { type: "deleteEffect"; trackId: string; effectId: string }
  | { type: "deleteEffectsByIds"; effectIds: readonly string[] }
  | { type: "duplicateEffect"; trackId: string; effectId: string }
  | { type: "toggleEffectVisible"; trackId: string; effectId: string }
  | { type: "toggleEffectsVisible"; effectIds: readonly string[] }
  | { type: "renameEffect"; trackId: string; effectId: string; name: string }
  | { type: "copyEffect"; effect: DecorEffect }
  | { type: "pasteEffect"; scope: PasteScope; effectIds?: readonly string[] }
  | { type: "updateAtmosphere"; patch: Partial<AtmosphereWidget>; record?: boolean }
  | { type: "undo" }
  | { type: "redo" };

interface HistorySelection {
  selectedTrackIds: string[];
  selectedGroupId: string | null;
  selectedEffectIds: string[];
  selectedSide: number | null;
}

interface HistoryEntry {
  app: EditorAppState;
  selection: HistorySelection;
}

function snapshotState(state: Pick<EditorStoreState, "app" | keyof HistorySelection>): string {
  const entry: HistoryEntry = {
    app: state.app,
    selection: {
      selectedTrackIds: state.selectedTrackIds,
      selectedGroupId: state.selectedGroupId,
      selectedEffectIds: state.selectedEffectIds,
      selectedSide: state.selectedSide,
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

  persistAppState(nextApp);
  return { ...candidate, undoStack, redoStack, pendingUndoSnap };
}

function updateDecor(
  app: EditorAppState,
  updater: (decor: DecorWidget) => DecorWidget,
): EditorAppState {
  return {
    ...app,
    widgets: {
      ...app.widgets,
      decor: updater(app.widgets.decor),
    },
  };
}

function updateDecorTracks(
  app: EditorAppState,
  updater: (tracks: DecorTrack[]) => DecorTrack[],
): EditorAppState {
  return updateDecor(app, (decor) => ({ ...decor, tracks: updater(decor.tracks) }));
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

function mapSelectedEffects(
  state: EditorStoreState,
  mapper: (eff: DecorEffect) => DecorEffect,
): EditorAppState {
  return mapEffectIds(state.app, state.selectedEffectIds, mapper);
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
  position: DropPosition = "before",
): EditorStoreState {
  if (fromId === toId) return state;
  const tracks = [...state.app.widgets.decor.tracks];
  const fromIdx = tracks.findIndex((t) => t.id === fromId);
  if (fromIdx < 0) return state;
  const [moved] = tracks.splice(fromIdx, 1);
  if (!moved) return state;
  const toIdx = tracks.findIndex((t) => t.id === toId);
  if (toIdx < 0) return state;
  const targetTrack = tracks[toIdx];
  const updatedMoved: DecorTrack = targetTrack?.groupId
    ? { ...moved, groupId: targetTrack.groupId }
    : (() => {
        const { groupId: _removed, ...rest } = moved;
        return rest;
      })();
  // List is rendered in reverse z-order: visual "before" is higher array index (toIdx + 1)
  const insertAt = position === "before" ? toIdx + 1 : toIdx;
  tracks.splice(insertAt, 0, updatedMoved);
  return withApp(
    state,
    updateDecor(state.app, (decor) => pruneEmptyGroups({ ...decor, tracks })),
    true,
  );
}

function ungroupSelectedState(state: EditorStoreState): EditorStoreState {
  if (state.selectedGroupId) {
    const gid = state.selectedGroupId;
    const memberIds = state.app.widgets.decor.tracks
      .filter((t) => t.groupId === gid)
      .map((t) => t.id);
    return withApp(
      state,
      updateDecor(state.app, (d) => ungroupById(d, gid)),
      true,
      { selectedGroupId: null, selectedTrackIds: memberIds },
    );
  }
  const groupIds = new Set(
    state.app.widgets.decor.tracks
      .filter((t) => state.selectedTrackIds.includes(t.id) && t.groupId)
      .map((t) => t.groupId as string),
  );
  if (groupIds.size === 0) return state;
  return withApp(
    state,
    updateDecor(state.app, (decor) => {
      let next = decor;
      for (const gid of groupIds) next = ungroupById(next, gid);
      return next;
    }),
    true,
  );
}

function addPresetToGroupState(
  state: EditorStoreState,
  groupId: string,
  preset: "line" | "frame" | "circle",
): EditorStoreState {
  const created = createTrackPreset(preset, state.app.size, state.app.widgets.decor.tracks);
  if (created.tracks.length === 0) return state;
  const createdIds = created.tracks.map((t) => t.id);
  const withGroup = addTracksToGroup(
    { ...state.app.widgets.decor, tracks: [...state.app.widgets.decor.tracks, ...created.tracks] },
    createdIds,
    groupId,
  );
  const selectSingle = createdIds.length === 1;
  return withApp(
    state,
    updateDecor(state.app, () => withGroup),
    true,
    {
      selectedGroupId: selectSingle ? null : groupId,
      selectedTrackIds: selectSingle ? createdIds : [],
      selectedEffectIds: [],
      selectedSide: null,
    },
  );
}

function ungroupByIdState(state: EditorStoreState, groupId: string): EditorStoreState {
  const memberIds = state.app.widgets.decor.tracks
    .filter((t) => t.groupId === groupId)
    .map((t) => t.id);
  return withApp(
    state,
    updateDecor(state.app, (d) => ungroupById(d, groupId)),
    true,
    state.selectedGroupId === groupId
      ? { selectedGroupId: null, selectedTrackIds: memberIds }
      : undefined,
  );
}

function handleGroupActions(
  state: EditorStoreState,
  action: EditorAction,
): EditorStoreState | null {
  switch (action.type) {
    case "selectGroup": {
      const hasMembers = state.app.widgets.decor.tracks.some((t) => t.groupId === action.groupId);
      if (!hasMembers) return state;
      return withSelection(state, {
        selectedGroupId: action.groupId,
        selectedTrackIds: [],
        selectedEffectIds: [],
        selectedSide: null,
      });
    }
    case "selectGroupLines": {
      const memberIds = state.app.widgets.decor.tracks
        .filter((t) => t.groupId === action.groupId)
        .map((t) => t.id);
      if (memberIds.length === 0) return state;
      return withSelection(state, {
        selectedGroupId: null,
        selectedTrackIds: memberIds,
        selectedEffectIds: [],
        selectedSide: null,
      });
    }
    case "addPresetToGroup":
      return addPresetToGroupState(state, action.groupId, action.preset);
    case "groupSelected": {
      const res = createGroupFromTracks(state.app.widgets.decor, state.selectedTrackIds);
      if (!res) return state;
      return withApp(
        state,
        updateDecor(state.app, () => res.decor),
        true,
        {
          selectedGroupId: res.groupId,
          selectedTrackIds: [],
          selectedEffectIds: [],
          selectedSide: null,
        },
      );
    }
    case "ungroup":
      return ungroupByIdState(state, action.groupId);
    case "ungroupSelected":
      return ungroupSelectedState(state);
    case "addTrackToGroup":
      return withApp(
        state,
        updateDecor(state.app, (d) => addTracksToGroup(d, [action.trackId], action.groupId)),
        true,
      );
    case "removeTrackFromGroup":
      return withApp(
        state,
        updateDecor(state.app, (d) => removeTracksFromGroup(d, [action.trackId])),
        true,
      );
    case "toggleGroupVisible":
      return withApp(
        state,
        updateDecor(state.app, (d) => toggleGroupVisible(d, action.groupId)),
        true,
      );
    case "deleteGroup": {
      const nextDecor = deleteGroup(state.app.widgets.decor, action.groupId);
      const fallback = nextDecor.tracks[nextDecor.tracks.length - 1];
      return withApp(
        state,
        updateDecor(state.app, () => nextDecor),
        true,
        {
          selectedGroupId: null,
          selectedTrackIds: fallback ? [fallback.id] : [],
          selectedEffectIds: fallback?.effects[0] ? [fallback.effects[0].id] : [],
          selectedSide: null,
        },
      );
    }
    case "duplicateGroup": {
      const res = duplicateGroup(state.app.widgets.decor, action.groupId);
      if (!res) return state;
      return withApp(
        state,
        updateDecor(state.app, () => res.decor),
        true,
        {
          selectedGroupId: res.groupId,
          selectedTrackIds: [],
          selectedEffectIds: [],
          selectedSide: null,
        },
      );
    }
    case "renameGroup":
      return withApp(
        state,
        updateDecor(state.app, (d) => renameGroup(d, action.groupId, action.name)),
        true,
      );
    default:
      return null;
  }
}

function deleteSelectedState(state: EditorStoreState): EditorStoreState {
  if (state.selectedGroupId) {
    const nextDecor = deleteGroup(state.app.widgets.decor, state.selectedGroupId);
    const fallback = nextDecor.tracks[nextDecor.tracks.length - 1];
    return withApp(
      state,
      updateDecor(state.app, () => nextDecor),
      true,
      {
        selectedGroupId: null,
        selectedTrackIds: fallback ? [fallback.id] : [],
        selectedEffectIds: [],
        selectedSide: null,
      },
    );
  }
  if (state.selectedEffectIds.length > 0) {
    const effSet = new Set(state.selectedEffectIds);
    const nextApp = updateDecorTracks(state.app, (tracks) =>
      tracks.map((t) => ({ ...t, effects: t.effects.filter((e) => !effSet.has(e.id)) })),
    );
    return withApp(state, nextApp, true, { selectedEffectIds: [], selectedSide: null });
  }
  if (state.selectedTrackIds.length > 0) {
    const trackSet = new Set(state.selectedTrackIds);
    const nextDecor = pruneEmptyGroups({
      ...state.app.widgets.decor,
      tracks: state.app.widgets.decor.tracks.filter((t) => !trackSet.has(t.id)),
    });
    const fallback = nextDecor.tracks[nextDecor.tracks.length - 1];
    return withApp(
      state,
      updateDecor(state.app, () => nextDecor),
      true,
      {
        selectedTrackIds: fallback ? [fallback.id] : [],
        selectedEffectIds: [],
        selectedSide: null,
      },
    );
  }
  return state;
}

function addTrackPresetState(
  state: EditorStoreState,
  preset: "line" | "frame" | "circle",
): EditorStoreState {
  const created = createTrackPreset(preset, state.app.size, state.app.widgets.decor.tracks);
  const nextApp = updateDecor(state.app, (decor) => ({
    ...decor,
    groups: created.group ? [...(decor.groups ?? []), created.group] : decor.groups,
    tracks: [...decor.tracks, ...created.tracks],
  }));
  return withApp(state, nextApp, true, {
    selectedGroupId: created.group ? created.group.id : null,
    selectedTrackIds: created.group ? [] : created.tracks.map((t) => t.id),
    selectedEffectIds: [],
    selectedSide: null,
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
    const nextDecor = pruneEmptyGroups({
      ...state.app.widgets.decor,
      tracks: state.app.widgets.decor.tracks.filter((t) => t.id !== action.trackId),
    });
    const fallback = nextDecor.tracks[0];
    return withApp(
      state,
      updateDecor(state.app, () => nextDecor),
      true,
      {
        selectedTrackIds: fallback ? [fallback.id] : [],
        selectedEffectIds: fallback?.effects[0] ? [fallback.effects[0].id] : [],
        selectedSide: null,
      },
    );
  }
  if (action.type === "deleteSelected") return deleteSelectedState(state);
  if (action.type === "duplicateTrack") return duplicateTrackState(state, action.trackId);
  if (action.type === "reorderTracks") {
    return reorderTrackState(state, action.fromId, action.toId, action.position);
  }
  if (action.type === "moveTrack") {
    const idx = state.app.widgets.decor.tracks.findIndex((t) => t.id === action.trackId);
    const nextTracks = shiftItemInArray(state.app.widgets.decor.tracks, idx, action.direction);
    return withApp(
      state,
      updateDecorTracks(state.app, () => nextTracks),
      true,
    );
  }
  if (action.type === "moveLayer") {
    const nextTracks = shiftSelectedLayers(
      state.app.widgets.decor.tracks,
      state.selectedTrackIds,
      state.selectedEffectIds,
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
  const track = state.app.widgets.decor.tracks.find((t) => t.id === trackId);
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
  const ids = targetIds ?? state.selectedEffectIds;
  const nextApp = mapEffectIds(state.app, ids, (e) => {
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
    return applyPatchToEffect(e, patch, state.selectedSide);
  });
  return withApp(state, nextApp, true);
}

function handleEffectEditActions(
  state: EditorStoreState,
  action: EditorAction,
): EditorStoreState | null {
  if (action.type === "updateEffects") {
    const ids = action.effectIds ?? state.selectedEffectIds;
    const nextApp = mapEffectIds(state.app, ids, (e) =>
      applyPatchToEffect(e, action.patch, state.selectedSide),
    );
    return withApp(state, nextApp, action.record ?? true);
  }
  if (action.type === "toggleEffectsVisible") {
    const idSet = new Set(action.effectIds);
    const matched = state.app.widgets.decor.tracks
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
    const nextApp = updateDecorTracks(state.app, (tracks) =>
      tracks.map((t) => ({ ...t, effects: t.effects.filter((e) => !idSet.has(e.id)) })),
    );
    return withApp(state, nextApp, true);
  }
  if (action.type === "resetSideKey" && state.selectedSide !== null) {
    const side = state.selectedSide;
    return withApp(
      state,
      mapSelectedEffects(state, (e) => removeSideKey(e, side, action.key)),
      true,
    );
  }
  if (action.type === "resetSingleSide" && state.selectedSide !== null) {
    const sideKey = String(state.selectedSide);
    const nextApp = mapSelectedEffects(state, (e) => {
      if (!e.sideOverrides?.[sideKey]) return e;
      const nextOv = { ...e.sideOverrides };
      delete nextOv[sideKey];
      return { ...e, sideOverrides: Object.keys(nextOv).length > 0 ? nextOv : undefined };
    });
    return withApp(state, nextApp, true);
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
    return withApp(state, nextApp, true, {
      selectedEffectIds: [],
      selectedSide: null,
    });
  }
  if (action.type === "moveEffect") {
    const nextTracks = moveEffectAcrossTracks(
      state.app.widgets.decor.tracks,
      action.fromTrackId,
      action.effectId,
      action.toTrackId,
      action.targetEffectId,
      action.position,
    );
    return withApp(
      state,
      updateDecorTracks(state.app, () => nextTracks),
      true,
      {
        selectedTrackIds: [action.toTrackId],
        selectedEffectIds: [action.effectId],
      },
    );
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
    persistAppState(entry.app);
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
    persistAppState(entry.app);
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
  if (action.type === "setTab") {
    const nextApp = { ...state.app, activeTab: action.tab };
    persistAppState(nextApp);
    return { ...state, app: nextApp };
  }
  if (action.type === "setSize") {
    return withApp(state, { ...state.app, size: action.size }, action.record ?? true);
  }
  if (action.type === "setAllowOverflow") {
    return withApp(state, { ...state.app, allowOverflow: action.allowOverflow }, true);
  }
  if (action.type === "setSide") return withSelection(state, { selectedSide: action.side });
  if (action.type === "selectTrack") {
    return withSelection(state, {
      selectedGroupId: null,
      selectedTrackIds: toggleSelectionId(
        state.selectedTrackIds,
        action.trackId,
        Boolean(action.multi),
      ),
      selectedEffectIds: [],
      selectedSide: null,
    });
  }
  if (action.type === "selectTracks") {
    const nextIds = action.additive
      ? Array.from(new Set([...state.selectedTrackIds, ...action.trackIds]))
      : [...action.trackIds];
    return withSelection(state, {
      selectedGroupId: null,
      selectedTrackIds: nextIds,
      selectedEffectIds: [],
      selectedSide: null,
    });
  }
  if (action.type === "clearSelection") {
    return withSelection(state, {
      selectedGroupId: null,
      selectedTrackIds: [],
      selectedEffectIds: [],
      selectedSide: null,
    });
  }
  if (action.type === "selectEffect") {
    const sel = selectEffectsWithTypeGuard(
      state.app.widgets.decor.tracks,
      state.selectedEffectIds,
      action.trackId,
      action.effectId,
      Boolean(action.multi),
    );
    return withSelection(state, {
      selectedGroupId: null,
      selectedTrackIds: sel.selectedTrackIds,
      selectedEffectIds: sel.selectedEffectIds,
      selectedSide: null,
    });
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
  const next =
    handleViewActions(state, action) ??
    handleGroupActions(state, action) ??
    handleTrackActions(state, action) ??
    handleEffectListActions(state, action) ??
    handleEffectEditActions(state, action) ??
    handleHistoryActions(state, action) ??
    state;
  if (
    next.selectedTrackIds !== state.selectedTrackIds ||
    next.selectedGroupId !== state.selectedGroupId ||
    next.selectedEffectIds !== state.selectedEffectIds ||
    next.selectedSide !== state.selectedSide
  ) {
    saveUiSelection({
      selectedTrackIds: next.selectedTrackIds,
      selectedGroupId: next.selectedGroupId,
      selectedEffectIds: next.selectedEffectIds,
      selectedSide: next.selectedSide,
    });
  }
  return next;
}
