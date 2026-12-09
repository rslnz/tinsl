import {
  autoFramePads,
  collectWidgetUrls,
  encodeWidgetUrl,
  type FramePads,
  localAssetIds,
  shortId,
} from "@tinsl/shared";
import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import { type ImageMap, loadExternalImage } from "../renderer/index.js";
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
import { decodeBlobToImage, getAssetBlob, putAssetBlob } from "./state/asset-store.js";
import { editorReducer, loadInitialStoreState } from "./state/editor-store.js";
import "./tokens.css";
import { IconButton } from "./ui/controls.js";
import { IconCloudSnow, IconKeyboard, IconSparkles } from "./ui/icons.js";

const PREVIEW_BG_KEY = "__previewBg__";

function isEditableElement(el: HTMLElement | null): boolean {
  return el?.tagName === "INPUT" || el?.tagName === "TEXTAREA" || Boolean(el?.isContentEditable);
}

function resolveHistoryShortcut(e: KeyboardEvent): "undo" | "redo" | null {
  if (!(e.metaKey || e.ctrlKey)) return null;
  const lower = e.key.toLowerCase();
  if (lower === "y") return "redo";
  if (lower === "z") return e.shiftKey ? "redo" : "undo";
  return null;
}

export function DashboardPage() {
  const [state, dispatch] = useReducer(editorReducer, undefined, loadInitialStoreState);
  const [images, setImages] = useState<ImageMap>({});
  const [assetPreviews, setAssetPreviews] = useState<Record<string, string>>({});
  const [paused, setPaused] = useState(false);
  const [cleanPreview, setCleanPreview] = useState(false);
  const [bgMode, setBgMode] = useState<StageBgMode>("grid");
  const [bgImageUrl, setBgImageUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const [urlModalOpen, setUrlModalOpen] = useState(false);

  const { app } = state;
  const activeWidget = app.widgets[app.activeTab];

  // Hydrate persisted OBS background screenshot from IndexedDB
  useEffect(() => {
    let activeUrl: string | null = null;
    getAssetBlob(PREVIEW_BG_KEY).then((blob) => {
      if (!blob) return;
      activeUrl = URL.createObjectURL(blob);
      setBgImageUrl(activeUrl);
    });
    return () => {
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, []);

  // Hydrate external URLs & IndexedDB local assets referenced by active widget
  useEffect(() => {
    let cancelled = false;
    const urls = collectWidgetUrls(activeWidget);
    const localIds = localAssetIds(activeWidget);

    for (const url of urls) {
      if (images[url]) continue;
      loadExternalImage(url, () => {
        if (!cancelled) setImages((prev) => ({ ...prev }));
      })
        .then((img) => {
          if (!cancelled) {
            setImages((prev) => ({ ...prev, [url]: img }));
            setAssetPreviews((prev) => ({ ...prev, [url]: url }));
          }
        })
        .catch(() => {
          // Ignore broken external image URLs
        });
    }

    for (const id of localIds) {
      if (images[id]) continue;
      getAssetBlob(id).then(async (blob) => {
        if (!blob || cancelled) return;
        const { image, previewUrl } = await decodeBlobToImage(blob, id);
        if (cancelled) {
          URL.revokeObjectURL(previewUrl);
          return;
        }
        setImages((prev) => ({ ...prev, [id]: image }));
        setAssetPreviews((prev) => ({ ...prev, [id]: previewUrl }));
      });
    }

    return () => {
      cancelled = true;
    };
  }, [activeWidget, images]);

  const pads: FramePads = useMemo(() => {
    if (activeWidget.type !== "decor") return [0, 0, 0, 0];
    return autoFramePads(activeWidget, app.size.w, app.size.h);
  }, [activeWidget, app.size.w, app.size.h]);

  const encodedParam = useMemo(() => encodeWidgetUrl(activeWidget, pads), [activeWidget, pads]);
  const obsUrl = `${window.location.origin}/w#w=${encodedParam}`;
  const hasLocalAssets = useMemo(() => localAssetIds(activeWidget).length > 0, [activeWidget]);

  const handleUploadAssets = useCallback(
    async (files: FileList, target: "effect" | "snow") => {
      const addedIds: string[] = [];
      for (const file of Array.from(files)) {
        const id = shortId("img");
        await putAssetBlob(id, file);
        const { image, previewUrl } = await decodeBlobToImage(file, id);
        setImages((prev) => ({ ...prev, [id]: image }));
        setAssetPreviews((prev) => ({ ...prev, [id]: previewUrl }));
        addedIds.push(id);
      }
      if (!addedIds.length) return;

      if (target === "snow") {
        const prevAssets = app.widgets.snow.assets ?? [];
        const prevOrder = app.widgets.snow.poolOrder ?? [];
        dispatch({
          type: "updateAtmosphere",
          patch: {
            assets: [...prevAssets, ...addedIds],
            poolOrder: [...prevOrder, ...addedIds.map((id) => `a:${id}`)],
          },
          record: true,
        });
        return;
      }

      const selEffId = state.selectedEffectIds[0];
      const track = app.widgets.decor.tracks.find((t) => t.effects.some((e) => e.id === selEffId));
      const eff = track?.effects.find((e) => e.id === selEffId);
      if (!eff) return;
      const prevAssets = eff.assets ?? [];
      const prevOrder = eff.poolOrder ?? [];
      dispatch({
        type: "updateEffects",
        patch: {
          assets: [...prevAssets, ...addedIds],
          poolOrder: [...prevOrder, ...addedIds.map((id) => `a:${id}`)],
        },
        record: true,
      });
    },
    [
      app.widgets.decor.tracks,
      app.widgets.snow.assets,
      app.widgets.snow.poolOrder,
      state.selectedEffectIds,
    ],
  );

  const handleUploadBg = useCallback(async (file: File) => {
    await putAssetBlob(PREVIEW_BG_KEY, file);
    const url = URL.createObjectURL(file);
    setBgImageUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
    setBgMode("image");
  }, []);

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

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setKeysOpen(false);
        setUrlModalOpen(false);
        return;
      }
      if (isEditableElement(e.target as HTMLElement | null)) return;

      const historyAction = resolveHistoryShortcut(e);
      if (historyAction) {
        e.preventDefault();
        dispatch({ type: historyAction });
        return;
      }
      if (e.key === " ") {
        e.preventDefault();
        setPaused((prev) => !prev);
      } else if (e.key === "?") {
        e.preventDefault();
        setKeysOpen((prev) => !prev);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const selectedTrack = app.widgets.decor.tracks.find((t) => state.selectedTrackIds.includes(t.id));
  const selectedEffect = selectedTrack?.effects.find((e) => state.selectedEffectIds.includes(e.id));

  const renderInspector = () => {
    if (app.activeTab === "snow") {
      return (
        <AtmosphereInspector
          widget={app.widgets.snow}
          assetPreviews={assetPreviews}
          onUpdate={(patch, record) => dispatch({ type: "updateAtmosphere", patch, record })}
          onUploadFiles={(files) => void handleUploadAssets(files, "snow")}
          onAddUrl={(url) => {
            const prevAssets = app.widgets.snow.assets ?? [];
            const prevOrder = app.widgets.snow.poolOrder ?? [];
            dispatch({
              type: "updateAtmosphere",
              patch: {
                assets: [...prevAssets, url],
                poolOrder: [...prevOrder, `a:${url}`],
              },
              record: true,
            });
          }}
          onRemoveAsset={(id) => {
            const nextAssets = (app.widgets.snow.assets ?? []).filter((a) => a !== id);
            const nextOrder = (app.widgets.snow.poolOrder ?? []).filter((t) => t !== `a:${id}`);
            dispatch({
              type: "updateAtmosphere",
              patch: { assets: nextAssets, poolOrder: nextOrder },
              record: true,
            });
          }}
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
          onUploadFiles={(files) => void handleUploadAssets(files, "effect")}
          onAddUrl={(url) => {
            const prevAssets = selectedEffect.assets ?? [];
            const prevOrder = selectedEffect.poolOrder ?? [];
            dispatch({
              type: "updateEffects",
              patch: {
                assets: [...prevAssets, url],
                poolOrder: [...prevOrder, `a:${url}`],
              },
              record: true,
            });
          }}
          onRemoveAsset={(id) => {
            const nextAssets = (selectedEffect.assets ?? []).filter((a) => a !== id);
            const nextOrder = (selectedEffect.poolOrder ?? []).filter((t) => t !== `a:${id}`);
            dispatch({
              type: "updateEffects",
              patch: { assets: nextAssets, poolOrder: nextOrder },
              record: true,
            });
          }}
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
          onUploadBgImage={(file) => void handleUploadBg(file)}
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
