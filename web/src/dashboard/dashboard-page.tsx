import { autoFramePads, encodeWidgetUrl, type FramePads, localAssetIds } from "@tinsl/shared";
import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import styles from "./dashboard-page.module.css";
import { ElementsCard } from "./elements-card.js";
import { ExportFooter } from "./export-footer.js";
import { downloadWidgetHtml } from "./export-html.js";
import { AtmosphereInspector } from "./inspectors/atmosphere-inspector.js";
import { GarlandInspector } from "./inspectors/garland-inspector.js";
import { TrackInspector } from "./inspectors/track-inspector.js";
import { WinterInspector } from "./inspectors/winter-inspector.js";
import { KeysModal, UrlModal } from "./modals.js";
import { Stage, type StageBgMode } from "./stage/stage.js";
import { editorReducer, loadInitialStoreState } from "./state/editor-store.js";
import { useWidgetAssets } from "./state/use-widget-assets.js";
import "./tokens.css";
import { IconButton } from "./ui/controls.js";
import { IconCloudSnow, IconKeyboard, IconSparkles } from "./ui/icons.js";

function isEditableElement(el: HTMLElement | null): boolean {
  return el?.tagName === "INPUT" || el?.tagName === "TEXTAREA" || Boolean(el?.isContentEditable);
}

type ShortcutAction = "escape" | "undo" | "redo" | "pause" | "keys" | "delete" | null;

// Match physical key codes so shortcuts work on Cyrillic and other non-Latin layouts
function resolveShortcutAction(e: KeyboardEvent): ShortcutAction {
  if (e.code === "Escape") return "escape";
  if (isEditableElement(e.target as HTMLElement | null)) return null;
  if (e.metaKey || e.ctrlKey) {
    if (e.code === "KeyY") return "redo";
    if (e.code === "KeyZ") return e.shiftKey ? "redo" : "undo";
    return null;
  }
  if (e.code === "Space") return "pause";
  if (e.key === "?") return "keys";
  if (e.code === "Delete" || e.code === "Backspace") return "delete";
  return null;
}

export function DashboardPage() {
  const [state, dispatch] = useReducer(editorReducer, undefined, loadInitialStoreState);
  const [paused, setPaused] = useState(false);
  const [cleanPreview, setCleanPreview] = useState(false);
  const [bgMode, setBgMode] = useState<StageBgMode>("grid");
  const [copied, setCopied] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const [urlModalOpen, setUrlModalOpen] = useState(false);

  const { app } = state;
  const activeWidget = app.widgets[app.activeTab];
  const { images, assetPreviews, bgImageUrl, uploadFiles, uploadBgImage } =
    useWidgetAssets(activeWidget);

  const pads: FramePads = useMemo(() => {
    if (activeWidget.type !== "decor") return [0, 0, 0, 0];
    return autoFramePads(activeWidget, app.size.w, app.size.h);
  }, [activeWidget, app.size.w, app.size.h]);

  const encodedParam = useMemo(() => encodeWidgetUrl(activeWidget, pads), [activeWidget, pads]);
  const obsUrl = `${window.location.origin}/w#w=${encodedParam}`;
  const hasLocalAssets = useMemo(() => localAssetIds(activeWidget).length > 0, [activeWidget]);

  const selectedTrack = app.widgets.decor.tracks.find((t) => state.selectedTrackIds.includes(t.id));
  const selectedEffect = selectedTrack?.effects.find((e) => state.selectedEffectIds.includes(e.id));

  const appendAssets = useCallback(
    async (files: FileList, target: "effect" | "snow") => {
      const addedIds = await uploadFiles(files);
      if (!addedIds.length) return;
      const tokens = addedIds.map((id) => `a:${id}`);

      if (target === "snow") {
        dispatch({
          type: "updateAtmosphere",
          patch: {
            assets: [...(app.widgets.snow.assets ?? []), ...addedIds],
            poolOrder: [...(app.widgets.snow.poolOrder ?? []), ...tokens],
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
          poolOrder: [...(selectedEffect.poolOrder ?? []), ...tokens],
        },
        record: true,
      });
    },
    [app.widgets.snow.assets, app.widgets.snow.poolOrder, selectedEffect, uploadFiles],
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
    if (app.activeTab !== "decor" || !selectedTrack) return;
    if (selectedEffect) {
      dispatch({ type: "deleteEffect", trackId: selectedTrack.id, effectId: selectedEffect.id });
    } else {
      dispatch({ type: "deleteTrack", trackId: selectedTrack.id });
    }
  }, [app.activeTab, selectedTrack, selectedEffect]);

  useEffect(() => {
    const actions: Record<Exclude<ShortcutAction, null>, () => void> = {
      escape: () => {
        setKeysOpen(false);
        setUrlModalOpen(false);
      },
      undo: () => dispatch({ type: "undo" }),
      redo: () => dispatch({ type: "redo" }),
      pause: () => setPaused((prev) => !prev),
      keys: () => setKeysOpen((prev) => !prev),
      delete: deleteSelected,
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const shortcut = resolveShortcutAction(e);
      if (!shortcut) return;
      if (shortcut !== "escape") e.preventDefault();
      actions[shortcut]();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deleteSelected]);

  const renderInspector = () => {
    if (app.activeTab === "snow") {
      return (
        <AtmosphereInspector
          widget={app.widgets.snow}
          assetPreviews={assetPreviews}
          onUpdate={(patch, record) => dispatch({ type: "updateAtmosphere", patch, record })}
          onUploadFiles={(files) => void appendAssets(files, "snow")}
          onAddUrl={(url) =>
            dispatch({
              type: "updateAtmosphere",
              patch: {
                assets: [...(app.widgets.snow.assets ?? []), url],
                poolOrder: [...(app.widgets.snow.poolOrder ?? []), `a:${url}`],
              },
              record: true,
            })
          }
          onRemoveAsset={(id) =>
            dispatch({
              type: "updateAtmosphere",
              patch: {
                assets: (app.widgets.snow.assets ?? []).filter((a) => a !== id),
                poolOrder: (app.widgets.snow.poolOrder ?? []).filter((t) => t !== `a:${id}`),
              },
              record: true,
            })
          }
        />
      );
    }

    if (selectedTrack && selectedEffect) {
      if (selectedEffect.type === "cap" || selectedEffect.type === "icicles") {
        return (
          <WinterInspector
            effect={selectedEffect}
            isEdgesTrack={selectedTrack.kind === "edges"}
            selectedSide={state.selectedSide}
            onSelectSide={(side) => dispatch({ type: "setSide", side })}
            onUpdate={(patch, record) => dispatch({ type: "updateEffects", patch, record })}
            onResetSideKey={(key) => dispatch({ type: "resetSideKey", key })}
            onResetAllSides={() => dispatch({ type: "resetAllSideOverrides" })}
          />
        );
      }

      return (
        <GarlandInspector
          effect={selectedEffect}
          isEdgesTrack={selectedTrack.kind === "edges"}
          selectedSide={state.selectedSide}
          hasClipboard={state.clipboard !== null}
          assetPreviews={assetPreviews}
          onSelectSide={(side) => dispatch({ type: "setSide", side })}
          onUpdate={(patch, record) => dispatch({ type: "updateEffects", patch, record })}
          onResetSideKey={(key) => dispatch({ type: "resetSideKey", key })}
          onResetAllSides={() => dispatch({ type: "resetAllSideOverrides" })}
          onCopy={() => dispatch({ type: "copyEffect", effect: selectedEffect })}
          onPaste={(scope) => dispatch({ type: "pasteEffect", scope })}
          onUploadFiles={(files) => void appendAssets(files, "effect")}
          onAddUrl={(url) =>
            dispatch({
              type: "updateEffects",
              patch: {
                assets: [...(selectedEffect.assets ?? []), url],
                poolOrder: [...(selectedEffect.poolOrder ?? []), `a:${url}`],
              },
              record: true,
            })
          }
          onRemoveAsset={(id) =>
            dispatch({
              type: "updateEffects",
              patch: {
                assets: (selectedEffect.assets ?? []).filter((a) => a !== id),
                poolOrder: (selectedEffect.poolOrder ?? []).filter((t) => t !== `a:${id}`),
              },
              record: true,
            })
          }
        />
      );
    }

    if (selectedTrack) {
      return (
        <TrackInspector
          track={selectedTrack}
          onUpdateTrack={(patch, record) =>
            dispatch({ type: "updateTrack", trackId: selectedTrack.id, patch, record })
          }
          onAddEffect={(kind) => dispatch({ type: "addEffect", trackId: selectedTrack.id, kind })}
        />
      );
    }

    return (
      <div className={styles.emptyInspector}>
        Select an element or add a new Line, Frame, or Circle.
      </div>
    );
  };

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.brandGroup}>
          <span className={styles.wordmark}>tinsl</span>
          <nav className={styles.tabs} aria-label="Widgets">
            <button
              type="button"
              className={`${styles.tabBtn} ${app.activeTab === "decor" ? styles.tabBtnActive : ""}`}
              onClick={() => dispatch({ type: "setTab", tab: "decor" })}
            >
              <IconSparkles size={15} />
              <span>Decor</span>
            </button>
            <button
              type="button"
              className={`${styles.tabBtn} ${app.activeTab === "snow" ? styles.tabBtnActive : ""}`}
              onClick={() => dispatch({ type: "setTab", tab: "snow" })}
            >
              <IconCloudSnow size={15} />
              <span>Atmosphere</span>
            </button>
          </nav>
        </div>

        <IconButton title="Keyboard shortcuts (?)" onClick={() => setKeysOpen(true)}>
          <IconKeyboard size={15} />
        </IconButton>
      </header>

      <div className={styles.body}>
        <Stage
          widget={activeWidget}
          size={app.size}
          pads={pads}
          images={images}
          selectedTrackIds={state.selectedTrackIds}
          paused={paused}
          cleanPreview={cleanPreview}
          bgMode={bgMode}
          bgImageUrl={bgImageUrl}
          onChangeSize={(size) => dispatch({ type: "setSize", size, record: true })}
          onTogglePaused={() => setPaused((prev) => !prev)}
          onToggleClean={() => setCleanPreview((prev) => !prev)}
          onChangeBgMode={setBgMode}
          onUploadBgImage={(file) => {
            void uploadBgImage(file).then(() => setBgMode("image"));
          }}
          onAddTrack={(preset) => dispatch({ type: "addTrack", preset })}
          onSelectTrack={(trackId) => dispatch({ type: "selectTrack", trackId })}
          onUpdateTrack={(trackId, patch, record) =>
            dispatch({ type: "updateTrack", trackId, patch, record })
          }
        />

        <aside className={styles.panel}>
          <div className={styles.panelTop}>
            <ElementsCard
              activeTab={app.activeTab}
              tracks={app.widgets.decor.tracks}
              selectedTrackIds={state.selectedTrackIds}
              selectedEffectIds={state.selectedEffectIds}
              onSelectTrack={(trackId, multi) => dispatch({ type: "selectTrack", trackId, multi })}
              onSelectEffect={(trackId, effectId, multi) =>
                dispatch({ type: "selectEffect", trackId, effectId, multi })
              }
              onAddTrack={(preset) => dispatch({ type: "addTrack", preset })}
              onToggleTrackVisible={(trackId, visible) =>
                dispatch({ type: "updateTrack", trackId, patch: { visible }, record: true })
              }
              onDuplicateTrack={(trackId) => dispatch({ type: "duplicateTrack", trackId })}
              onDeleteTrack={(trackId) => dispatch({ type: "deleteTrack", trackId })}
              onReorderTracks={(fromId, toId) => dispatch({ type: "reorderTracks", fromId, toId })}
              onAddEffect={(trackId, kind) => dispatch({ type: "addEffect", trackId, kind })}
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

          <div className={styles.inspectorScroll}>{renderInspector()}</div>

          <ExportFooter
            size={app.size}
            pads={pads}
            hasLocalAssets={hasLocalAssets}
            urlTooLong={obsUrl.length > 4000}
            canUndo={state.undoStack.length > 0}
            canRedo={state.redoStack.length > 0}
            copied={copied}
            onUndo={() => dispatch({ type: "undo" })}
            onRedo={() => dispatch({ type: "redo" })}
            onCopyUrl={handleCopyUrl}
            onExportHtml={() => void downloadWidgetHtml(activeWidget, pads, window.location.origin)}
          />
        </aside>
      </div>

      {keysOpen ? <KeysModal onClose={() => setKeysOpen(false)} /> : null}
      {urlModalOpen ? <UrlModal url={obsUrl} onClose={() => setUrlModalOpen(false)} /> : null}
    </div>
  );
}
