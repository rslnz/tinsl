import { autoFramePads, encodeWidgetUrl, type FramePads, localAssetIds } from "@tinsl/shared";
import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import styles from "./dashboard-page.module.css";
import { ElementsCard } from "./elements-card.js";
import { ExportFooter } from "./export-footer.js";
import { downloadWidgetHtml } from "./export-html.js";
import { InspectorPanel } from "./inspector-panel.js";
import { KeysModal } from "./keys-modal.js";
import { Stage, type StageBgMode } from "./stage/stage.js";
import {
  buildMoveGroupSnapshot,
  type SelectedVertex,
  translateMoveGroup,
} from "./stage/stage-geometry.js";
import { editorReducer, loadInitialStoreState } from "./state/editor-store.js";
import { useWidgetAssets } from "./state/use-widget-assets.js";
import "./tokens.css";
import { Topbar } from "./topbar.js";
import { UrlModal } from "./url-modal.js";

function isEditableElement(el: HTMLElement | null): boolean {
  return (
    el?.tagName === "INPUT" ||
    el?.tagName === "TEXTAREA" ||
    el?.tagName === "SELECT" ||
    Boolean(el?.isContentEditable)
  );
}

type ShortcutAction =
  | "escape"
  | "undo"
  | "redo"
  | "group"
  | "ungroup"
  | "pause"
  | "keys"
  | "delete"
  | "layerUp"
  | "layerDown"
  | "nudgeLeft"
  | "nudgeRight"
  | "nudgeUp"
  | "nudgeDown"
  | null;

const CODE_SHORTCUTS: Record<string, ShortcutAction> = {
  Space: "pause",
  Delete: "delete",
  Backspace: "delete",
  BracketRight: "layerUp",
  BracketLeft: "layerDown",
  ArrowLeft: "nudgeLeft",
  ArrowRight: "nudgeRight",
  ArrowUp: "nudgeUp",
  ArrowDown: "nudgeDown",
};

function resolveModShortcut(e: KeyboardEvent): ShortcutAction {
  if (e.code === "KeyY") return "redo";
  if (e.code === "KeyZ") return e.shiftKey ? "redo" : "undo";
  if (e.code === "KeyG") return e.shiftKey ? "ungroup" : "group";
  return null;
}

// Match physical key codes so shortcuts work on Cyrillic and other non-Latin layouts
function resolveShortcutAction(e: KeyboardEvent): ShortcutAction {
  if (e.code === "Escape") return "escape";
  if (isEditableElement(e.target as HTMLElement | null)) return null;
  if (e.metaKey || e.ctrlKey) return resolveModShortcut(e);
  if (e.key === "?") return "keys";
  return CODE_SHORTCUTS[e.code] ?? null;
}

function nudgePointAt(
  points: readonly ([number, number] | [number, number, number])[],
  index: number,
  dx: number,
  dy: number,
): Array<[number, number] | [number, number, number]> {
  return points.map((pt, i) => {
    if (i !== index) return [...pt] as [number, number] | [number, number, number];
    const nx = Number(Math.max(0, Math.min(1, pt[0] + dx)).toFixed(4));
    const ny = Number(Math.max(0, Math.min(1, pt[1] + dy)).toFixed(4));
    return pt[2] ? [nx, ny, pt[2]] : [nx, ny];
  });
}

function buildAppendedPoolOrder(
  shapes: readonly string[] | undefined,
  defaultShape: string,
  assets: readonly string[] | undefined,
  existingOrder: readonly string[] | undefined,
  newTokens: readonly string[],
): string[] {
  const safeAssets = assets ?? [];
  const safeShapes = shapes ?? (safeAssets.length ? [] : [defaultShape]);
  const baseOrder = existingOrder ?? [
    ...safeShapes.map((s) => `s:${s}`),
    ...safeAssets.map((a) => `a:${a}`),
  ];
  return [...baseOrder, ...newTokens];
}

export function DashboardPage() {
  const [state, dispatch] = useReducer(editorReducer, undefined, loadInitialStoreState);
  const [paused, setPaused] = useState(
    () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
  );
  const [cleanPreview, setCleanPreview] = useState(false);
  const [bgMode, setBgMode] = useState<StageBgMode>("dark");
  const [selectedVertex, setSelectedVertex] = useState<SelectedVertex | null>(null);
  const [copied, setCopied] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const [urlModalOpen, setUrlModalOpen] = useState(false);

  const { app } = state;
  const activeWidget = app.widgets[app.activeTab];
  const { images, assetPreviews, bgImageUrl, uploadFiles, uploadBgImage, clearBgImage } =
    useWidgetAssets(activeWidget);

  useEffect(() => {
    if (bgImageUrl) setBgMode("image");
  }, [bgImageUrl]);

  const handleChangeBgMode = useCallback(
    (mode: StageBgMode) => {
      if (mode !== "image" && bgImageUrl) {
        void clearBgImage();
      }
      setBgMode(mode);
    },
    [bgImageUrl, clearBgImage],
  );

  const allowOverflow = Boolean(app.allowOverflow);

  const pads: FramePads = useMemo(() => {
    if (activeWidget.type !== "decor" || !allowOverflow) return [0, 0, 0, 0];
    return autoFramePads(activeWidget, app.size.w, app.size.h);
  }, [activeWidget, allowOverflow, app.size.w, app.size.h]);

  const encodedParam = useMemo(() => encodeWidgetUrl(activeWidget, pads), [activeWidget, pads]);
  const obsUrl = `${window.location.origin}/w#w=${encodedParam}`;
  const hasLocalAssets = useMemo(() => localAssetIds(activeWidget).length > 0, [activeWidget]);

  const selectedGroup = useMemo(() => {
    if (!state.selectedGroupId) return null;
    return (app.widgets.decor.groups ?? []).find((g) => g.id === state.selectedGroupId) ?? null;
  }, [app.widgets.decor.groups, state.selectedGroupId]);
  const selectedGroupTracks = useMemo(() => {
    if (!selectedGroup) return [];
    return app.widgets.decor.tracks.filter((t) => t.groupId === selectedGroup.id);
  }, [app.widgets.decor.tracks, selectedGroup]);
  const selectedTracks = app.widgets.decor.tracks.filter((t) =>
    state.selectedTrackIds.includes(t.id),
  );
  const stageSelectedTrackIds = useMemo(
    () => (selectedGroup ? selectedGroupTracks.map((t) => t.id) : state.selectedTrackIds),
    [selectedGroup, selectedGroupTracks, state.selectedTrackIds],
  );
  const selectedTrack = selectedTracks[0];
  const selectedEffect = selectedTrack?.effects.find((e) => state.selectedEffectIds.includes(e.id));

  const appendAssets = useCallback(
    async (files: FileList, target: "effect" | "snow") => {
      const addedIds = await uploadFiles(files);
      if (!addedIds.length) return;
      const tokens = addedIds.map((id) => `a:${id}`);

      if (target === "snow") {
        const snow = app.widgets.snow;
        dispatch({
          type: "updateAtmosphere",
          patch: {
            assets: [...(snow.assets ?? []), ...addedIds],
            poolOrder: buildAppendedPoolOrder(
              snow.flakeShapes,
              "dot",
              snow.assets,
              snow.poolOrder,
              tokens,
            ),
          },
          record: true,
        });
        return;
      }

      if (!selectedEffect) return;
      dispatch({
        type: "updateEffects",
        patch: {
          assets: [...(selectedEffect.assets ?? []), ...addedIds],
          poolOrder: buildAppendedPoolOrder(
            selectedEffect.bulbShapes,
            "classic",
            selectedEffect.assets,
            selectedEffect.poolOrder,
            tokens,
          ),
        },
        record: true,
      });
    },
    [app.widgets.snow, selectedEffect, uploadFiles],
  );

  const handleCopyUrl = useCallback(() => {
    if (!navigator.clipboard?.writeText) {
      setUrlModalOpen(true);
      return;
    }
    navigator.clipboard
      .writeText(obsUrl)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => setUrlModalOpen(true));
  }, [obsUrl]);

  const deleteSelected = useCallback(() => {
    if (app.activeTab !== "decor") return;
    if (selectedVertex) {
      const track = app.widgets.decor.tracks.find((t) => t.id === selectedVertex.trackId);
      if (!track?.points || track.points.length <= 2) return;
      const nextPts = track.points.filter((_, i) => i !== selectedVertex.index);
      dispatch({
        type: "updateTrack",
        trackId: track.id,
        patch: { points: nextPts },
        record: true,
      });
      setSelectedVertex(null);
      return;
    }
    dispatch({ type: "deleteSelected" });
  }, [app.activeTab, app.widgets.decor.tracks, selectedVertex]);

  const nudgeSelected = useCallback(
    (dxPx: number, dyPx: number) => {
      if (app.activeTab !== "decor") return;
      const dx = dxPx / Math.max(1, app.size.w);
      const dy = dyPx / Math.max(1, app.size.h);

      if (selectedVertex) {
        const track = app.widgets.decor.tracks.find((t) => t.id === selectedVertex.trackId);
        if (!track?.points) return;
        dispatch({
          type: "updateTrack",
          trackId: track.id,
          patch: { points: nudgePointAt(track.points, selectedVertex.index, dx, dy) },
          record: true,
        });
        return;
      }

      if (stageSelectedTrackIds.length === 0) return;
      const snap = buildMoveGroupSnapshot(
        app.widgets.decor.tracks,
        stageSelectedTrackIds,
        app.size.w,
        app.size.h,
      );
      if (!snap) return;
      const moved = translateMoveGroup(snap, dx, dy);
      if (moved.length === 0) return;
      dispatch({
        type: "batchUpdateTracks",
        updates: moved.map((m) => ({ trackId: m.trackId, patch: { points: m.points } })),
        record: true,
      });
    },
    [
      app.activeTab,
      app.size.h,
      app.size.w,
      app.widgets.decor.tracks,
      selectedVertex,
      stageSelectedTrackIds,
    ],
  );

  useEffect(() => {
    const actions: Record<Exclude<ShortcutAction, null>, (e: KeyboardEvent) => void> = {
      escape: () => {
        if (keysOpen || urlModalOpen) {
          setKeysOpen(false);
          setUrlModalOpen(false);
          return;
        }
        if (selectedVertex) {
          setSelectedVertex(null);
          return;
        }
        dispatch({ type: "clearSelection" });
      },
      undo: () => {
        setSelectedVertex(null);
        dispatch({ type: "undo" });
      },
      redo: () => {
        setSelectedVertex(null);
        dispatch({ type: "redo" });
      },
      group: () => dispatch({ type: "groupSelected" }),
      ungroup: () => dispatch({ type: "ungroupSelected" }),
      pause: () => setPaused((prev) => !prev),
      keys: () => setKeysOpen((prev) => !prev),
      delete: deleteSelected,
      layerUp: () => dispatch({ type: "moveLayer", direction: "up" }),
      layerDown: () => dispatch({ type: "moveLayer", direction: "down" }),
      nudgeLeft: (e) => nudgeSelected(e.shiftKey ? -10 : -1, 0),
      nudgeRight: (e) => nudgeSelected(e.shiftKey ? 10 : 1, 0),
      nudgeUp: (e) => nudgeSelected(0, e.shiftKey ? -10 : -1),
      nudgeDown: (e) => nudgeSelected(0, e.shiftKey ? 10 : 1),
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const shortcut = resolveShortcutAction(e);
      if (!shortcut) return;
      if (shortcut !== "escape") e.preventDefault();
      actions[shortcut](e);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deleteSelected, keysOpen, nudgeSelected, selectedVertex, urlModalOpen]);

  return (
    <div className={styles.shell}>
      <Topbar
        activeTab={app.activeTab}
        canUndo={state.undoStack.length > 0}
        canRedo={state.redoStack.length > 0}
        onSelectTab={(tab) => dispatch({ type: "setTab", tab })}
        onUndo={() => {
          setSelectedVertex(null);
          dispatch({ type: "undo" });
        }}
        onRedo={() => {
          setSelectedVertex(null);
          dispatch({ type: "redo" });
        }}
        onOpenKeys={() => setKeysOpen(true)}
      />

      <main className={styles.body}>
        <Stage
          widget={activeWidget}
          size={app.size}
          pads={pads}
          allowOverflow={allowOverflow}
          images={images}
          selectedTrackIds={stageSelectedTrackIds}
          selectedVertex={selectedVertex}
          paused={paused}
          cleanPreview={cleanPreview}
          bgMode={bgMode}
          bgImageUrl={bgImageUrl}
          onChangeSize={(size) => dispatch({ type: "setSize", size, record: true })}
          onTogglePaused={() => setPaused((prev) => !prev)}
          onToggleClean={() => setCleanPreview((prev) => !prev)}
          onChangeBgMode={handleChangeBgMode}
          onUploadBgImage={(file) => {
            void uploadBgImage(file).then(() => setBgMode("image"));
          }}
          onAddTrack={(preset) => dispatch({ type: "addTrack", preset })}
          onSelectTrack={(trackId, multi) => {
            setSelectedVertex(null);
            dispatch({ type: "selectTrack", trackId, multi });
          }}
          onSelectTracks={(trackIds, additive) => {
            setSelectedVertex(null);
            dispatch({ type: "selectTracks", trackIds, additive });
          }}
          onSelectVertex={setSelectedVertex}
          onClearSelection={() => dispatch({ type: "clearSelection" })}
          onUpdateTrack={(trackId, patch, record) =>
            dispatch({ type: "updateTrack", trackId, patch, record })
          }
          onBatchUpdateTracks={(updates, record) =>
            dispatch({ type: "batchUpdateTracks", updates, record })
          }
        />

        <aside className={styles.panel}>
          <div className={styles.panelTop}>
            <ElementsCard
              activeTab={app.activeTab}
              tracks={app.widgets.decor.tracks}
              groups={app.widgets.decor.groups ?? []}
              selectedTrackIds={state.selectedTrackIds}
              selectedGroupId={state.selectedGroupId}
              selectedEffectIds={state.selectedEffectIds}
              onSelectTrack={(trackId, multi) => {
                setSelectedVertex(null);
                dispatch({ type: "selectTrack", trackId, multi });
              }}
              onSelectGroup={(groupId) => {
                setSelectedVertex(null);
                dispatch({ type: "selectGroup", groupId });
              }}
              onSelectGroupLines={(groupId) => {
                setSelectedVertex(null);
                dispatch({ type: "selectGroupLines", groupId });
              }}
              onAddPresetToGroup={(groupId, preset) => {
                setSelectedVertex(null);
                dispatch({ type: "addPresetToGroup", groupId, preset });
              }}
              onSelectEffect={(trackId, effectId, multi) => {
                setSelectedVertex(null);
                dispatch({ type: "selectEffect", trackId, effectId, multi });
              }}
              onAddTrack={(preset) => dispatch({ type: "addTrack", preset })}
              onGroupSelected={() => dispatch({ type: "groupSelected" })}
              onUngroup={(groupId) => dispatch({ type: "ungroup", groupId })}
              onAddTrackToGroup={(trackId, groupId) =>
                dispatch({ type: "addTrackToGroup", trackId, groupId })
              }
              onRemoveTrackFromGroup={(trackId) =>
                dispatch({ type: "removeTrackFromGroup", trackId })
              }
              onToggleGroupVisible={(groupId) => dispatch({ type: "toggleGroupVisible", groupId })}
              onRenameGroup={(groupId, name) => dispatch({ type: "renameGroup", groupId, name })}
              onDuplicateGroup={(groupId) => dispatch({ type: "duplicateGroup", groupId })}
              onDeleteGroup={(groupId) => dispatch({ type: "deleteGroup", groupId })}
              onToggleTrackVisible={(trackId, visible) =>
                dispatch({ type: "updateTrack", trackId, patch: { visible }, record: true })
              }
              onRenameTrack={(trackId, name) =>
                dispatch({
                  type: "updateTrack",
                  trackId,
                  patch: { name: name || undefined },
                  record: true,
                })
              }
              onDuplicateTrack={(trackId) => dispatch({ type: "duplicateTrack", trackId })}
              onDeleteTrack={(trackId) => dispatch({ type: "deleteTrack", trackId })}
              onReorderTracks={(fromId, toId, position) =>
                dispatch({ type: "reorderTracks", fromId, toId, position })
              }
              onMoveTrack={(trackId, direction) =>
                dispatch({ type: "moveTrack", trackId, direction })
              }
              onMoveEffect={(fromTrackId, effectId, toTrackId, targetEffectId, position) =>
                dispatch({
                  type: "moveEffect",
                  fromTrackId,
                  effectId,
                  toTrackId,
                  targetEffectId,
                  position,
                })
              }
              onMoveEffectOrder={(trackId, effectId, direction) =>
                dispatch({ type: "moveEffectOrder", trackId, effectId, direction })
              }
              onAddEffect={(trackId, kind) => dispatch({ type: "addEffect", trackId, kind })}
              onRenameEffect={(trackId, effectId, name) =>
                dispatch({ type: "renameEffect", trackId, effectId, name })
              }
              onToggleEffectVisible={(trackId, effectId) =>
                dispatch({ type: "toggleEffectVisible", trackId, effectId })
              }
              onDuplicateEffect={(trackId, effectId) =>
                dispatch({ type: "duplicateEffect", trackId, effectId })
              }
              onDeleteEffect={(trackId, effectId) =>
                dispatch({ type: "deleteEffect", trackId, effectId })
              }
            />
          </div>

          <div className={styles.inspectorScroll}>
            <InspectorPanel
              activeTab={app.activeTab}
              size={app.size}
              snowWidget={app.widgets.snow}
              selectedTrack={selectedTrack}
              selectedTracks={selectedTracks}
              selectedGroup={selectedGroup}
              selectedGroupTracks={selectedGroupTracks}
              selectedEffect={selectedEffect}
              selectedEffectCount={state.selectedEffectIds.length}
              selectedVertex={selectedVertex}
              selectedSide={state.selectedSide}
              clipboards={state.clipboards}
              assetPreviews={assetPreviews}
              onSelectVertex={setSelectedVertex}
              onSelectSide={(side) => dispatch({ type: "setSide", side })}
              onUpdateTrack={(trackId, patch, record) =>
                dispatch({ type: "updateTrack", trackId, patch, record })
              }
              onBatchUpdateTracks={(updates, record) =>
                dispatch({ type: "batchUpdateTracks", updates, record })
              }
              onRenameGroup={(groupId, name) => dispatch({ type: "renameGroup", groupId, name })}
              onSelectGroupLines={(groupId) => {
                setSelectedVertex(null);
                dispatch({ type: "selectGroupLines", groupId });
              }}
              onAddPresetToGroup={(groupId, preset) => {
                setSelectedVertex(null);
                dispatch({ type: "addPresetToGroup", groupId, preset });
              }}
              onRenameEffect={(trackId, effectId, name) =>
                dispatch({ type: "renameEffect", trackId, effectId, name })
              }
              onAddEffect={(trackId, kind, trackIds) =>
                dispatch({ type: "addEffect", trackId, kind, trackIds })
              }
              onUpdateEffects={(patch, record) =>
                dispatch({ type: "updateEffects", patch, record })
              }
              onResetSideKey={(key) => dispatch({ type: "resetSideKey", key })}
              onResetSide={() => dispatch({ type: "resetSingleSide" })}
              onResetAllSides={() => dispatch({ type: "resetAllSideOverrides" })}
              onCopyEffect={(effect) => dispatch({ type: "copyEffect", effect })}
              onPasteEffect={(scope) => dispatch({ type: "pasteEffect", scope })}
              onUpdateAtmosphere={(patch, record) =>
                dispatch({ type: "updateAtmosphere", patch, record })
              }
              onUploadFiles={(files, target) => void appendAssets(files, target)}
            />
          </div>

          <ExportFooter
            size={app.size}
            pads={pads}
            showOverflowToggle={activeWidget.type === "decor"}
            allowOverflow={allowOverflow}
            hasLocalAssets={hasLocalAssets}
            urlTooLong={obsUrl.length > 4000}
            copied={copied}
            onChangeAllowOverflow={(value) =>
              dispatch({ type: "setAllowOverflow", allowOverflow: value })
            }
            onCopyUrl={handleCopyUrl}
            onExportHtml={() => void downloadWidgetHtml(activeWidget, pads)}
          />
        </aside>
      </main>

      {keysOpen ? <KeysModal onClose={() => setKeysOpen(false)} /> : null}
      {urlModalOpen ? <UrlModal url={obsUrl} onClose={() => setUrlModalOpen(false)} /> : null}
    </div>
  );
}
