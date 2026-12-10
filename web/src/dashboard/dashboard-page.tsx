import { useEffect, useMemo, useReducer, useState } from "react";
import { DashboardInspector } from "./dashboard-inspector.js";
import styles from "./dashboard-page.module.css";
import { ExportFooter } from "./export-footer.js";
import { downloadWidgetHtml } from "./export-html.js";
import { KeysModal } from "./keys-modal.js";
import { ObsDialog } from "./obs/obs-dialog.js";
import { Stage } from "./stage/stage.js";
import type { SelectedVertex } from "./stage/stage-geometry.js";
import { selectedWidget } from "./state/editor-project.js";
import { editorReducer, loadInitialStoreState, persistAppState } from "./state/editor-store.js";
import "./tokens.css";
import { Topbar } from "./topbar.js";
import { UrlModal } from "./url-modal.js";
import { useDashboardExport } from "./use-dashboard-export.js";
import { useDashboardPreview } from "./use-dashboard-preview.js";
import { useDashboardShortcuts } from "./use-dashboard-shortcuts.js";
import { useAppendAssets, useSelectionEdits } from "./use-editor-actions.js";
import { widgetSize } from "./widget-snapshot.js";

export function DashboardPage() {
  const [state, dispatch] = useReducer(editorReducer, undefined, loadInitialStoreState);
  const [paused, setPaused] = useState(
    () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
  );
  const [selectedVertex, setSelectedVertex] = useState<SelectedVertex | null>(null);
  const [keysOpen, setKeysOpen] = useState(false);

  const { app } = state;
  const activeWidget = selectedWidget(app).config;
  const activeTab = activeWidget.type === "snow" ? "snow" : "decor";

  useEffect(() => {
    persistAppState(app);
  }, [app]);

  const preview = useDashboardPreview(activeWidget);

  const allowOverflow = Boolean(app.allowOverflow);

  const { pads } = useMemo(() => widgetSize(activeWidget, app), [activeWidget, app]);

  const {
    obs,
    obsOpen,
    setObsOpen,
    obsUrl,
    hasLocalAssets,
    copied,
    urlModalOpen,
    setUrlModalOpen,
    handleCopyUrl,
  } = useDashboardExport(app, activeWidget, pads);

  const appendAssets = useAppendAssets(app, preview.uploadFiles, dispatch);

  const { deleteSelected, nudgeSelected } = useSelectionEdits(
    state,
    activeTab,
    selectedVertex,
    dispatch,
    setSelectedVertex,
  );

  useDashboardShortcuts({
    activeTab,
    dispatch,
    keysOpen,
    urlModalOpen,
    selectedVertex,
    setSelectedVertex,
    setKeysOpen,
    setUrlModalOpen,
    setPaused,
    deleteSelected,
    nudgeSelected,
  });

  return (
    <div className={styles.shell}>
      <Topbar
        widgets={app.widgets}
        activeWidgetId={app.activeWidgetId}
        canUndo={state.undoStack.length > 0}
        canRedo={state.redoStack.length > 0}
        onSelectWidget={(id) => {
          setSelectedVertex(null);
          dispatch({ type: "selectWidget", id });
        }}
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
          images={preview.images}
          selectedTrackIds={state.selectedTrackIds}
          selectedVertex={selectedVertex}
          paused={paused}
          cleanPreview={preview.cleanPreview}
          bgMode={preview.bgMode}
          bgImageUrl={preview.bgImageUrl}
          onChangeSize={(size) => dispatch({ type: "setSize", size, record: true })}
          onTogglePaused={() => setPaused((prev) => !prev)}
          onToggleClean={() => preview.setCleanPreview((prev) => !prev)}
          onChangeBgMode={preview.handleChangeBgMode}
          onUploadBgImage={(file) => {
            void preview.uploadBgImage(file).then(() => preview.setBgMode("image"));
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
          <DashboardInspector
            state={state}
            activeTab={activeTab}
            selectedVertex={selectedVertex}
            setSelectedVertex={setSelectedVertex}
            assetPreviews={preview.assetPreviews}
            dispatch={dispatch}
            appendAssets={appendAssets}
          />

          <ExportFooter
            project={app}
            onConnectObs={() => {
              obs.openSettings();
              setObsOpen(true);
            }}
            obsStatus={obs.summary}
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

      {obsOpen ? <ObsDialog obs={obs} onClose={() => setObsOpen(false)} /> : null}
      {keysOpen ? <KeysModal onClose={() => setKeysOpen(false)} /> : null}
      {urlModalOpen ? <UrlModal url={obsUrl} onClose={() => setUrlModalOpen(false)} /> : null}
    </div>
  );
}
