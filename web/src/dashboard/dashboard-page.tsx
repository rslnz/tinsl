import { useEffect, useMemo, useReducer, useState } from "react";
import { CanvasSettings } from "./canvas-settings.js";
import { DashboardElements } from "./dashboard-elements.js";
import { DashboardInspector } from "./dashboard-inspector.js";
import { DashboardObsDialog, DashboardOutput } from "./dashboard-output.js";
import styles from "./dashboard-page.module.css";
import { DashboardSidebar } from "./dashboard-sidebar.js";
import { DashboardStage } from "./dashboard-stage.js";
import type { ElementKind } from "./elements/add-element-menu.js";
import { KeysModal } from "./keys-modal.js";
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
import { useWidgetCommands } from "./use-widget-commands.js";
import { WidgetDialog } from "./widget-dialog.js";
import { widgetSize } from "./widget-snapshot.js";

export function DashboardPage() {
  const [state, dispatch] = useReducer(editorReducer, undefined, loadInitialStoreState);
  const [paused, setPaused] = useState(
    () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
  );
  const [selectedVertex, setSelectedVertex] = useState<SelectedVertex | null>(null);
  const [keysOpen, setKeysOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const { app } = state;
  const widget = selectedWidget(app);
  const { config: activeWidget } = widget;

  useEffect(() => {
    persistAppState(app);
  }, [app]);

  const preview = useDashboardPreview(activeWidget);

  const { pads, width, height } = useMemo(() => widgetSize(widget), [widget]);
  const output = useDashboardExport(app, activeWidget, pads);
  const widgets = useWidgetCommands(app, dispatch, () => setSelectedVertex(null));
  const deletedWidget = state.removedWidgets.find(
    ({ widget }) => widget.id === widgets.lastDeletedId,
  )?.widget;
  const appendAssets = useAppendAssets(widget.id, preview.uploadFiles, dispatch);

  const { deleteSelected, nudgeSelected } = useSelectionEdits(
    state,
    selectedVertex,
    dispatch,
    setSelectedVertex,
  );

  useDashboardShortcuts({
    dispatch,
    keysOpen,
    urlModalOpen: output.urlModalOpen,
    closeWidgetDialog: widgets.dialog ? widgets.close : undefined,
    closeSidebar:
      sidebarOpen && !keysOpen && !output.urlModalOpen ? () => setSidebarOpen(false) : undefined,
    selectedVertex,
    setSelectedVertex,
    setKeysOpen,
    setUrlModalOpen: output.setUrlModalOpen,
    setPaused,
    deleteSelected,
    nudgeSelected,
  });

  function addElement(kind: ElementKind) {
    setSelectedVertex(null);
    dispatch(kind === "line" ? { type: "addTrack", preset: "line" } : { type: "addAtmosphere" });
  }

  return (
    <div className={styles.shell}>
      <Topbar
        app={app}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((open) => !open)}
        obsStatus={output.obs.status}
        onOpenObsConnection={() => output.setObsDialog("connection")}
        onOpenKeys={() => setKeysOpen(true)}
      />

      <main className={styles.body}>
        <DashboardSidebar
          widgets={app.widgets}
          activeWidgetId={widget.id}
          commands={widgets.commands}
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          widgetOutput={<DashboardOutput widget={widget} pads={pads} output={output} />}
          deletedWidget={deletedWidget}
          onRestoreDeleted={() => {
            setSelectedVertex(null);
            dispatch({ type: "restoreDeletedWidget" });
          }}
        >
          <CanvasSettings
            key={`canvas-${widget.id}`}
            widget={widget}
            width={width}
            height={height}
            dispatch={dispatch}
          />
          <DashboardElements
            key={`elements-${widget.id}`}
            onAddElement={addElement}
            state={state}
            clearVertex={() => setSelectedVertex(null)}
            dispatch={dispatch}
          />
        </DashboardSidebar>

        <DashboardStage
          onAddElement={addElement}
          widget={widget}
          pads={pads}
          preview={preview}
          selectedTrackIds={state.selectedLayerIds}
          selectedVertex={selectedVertex}
          setSelectedVertex={setSelectedVertex}
          paused={paused}
          widgetHistory={state.widgetHistory.get(widget.id)}
          setPaused={setPaused}
          dispatch={dispatch}
        />
        <aside className={styles.panel}>
          <DashboardInspector
            state={state}
            selectedVertex={selectedVertex}
            setSelectedVertex={setSelectedVertex}
            assetPreviews={preview.assetPreviews}
            dispatch={dispatch}
            appendAssets={appendAssets}
          />
        </aside>
      </main>

      <DashboardObsDialog output={output} />
      {widgets.dialog && (
        <WidgetDialog
          key={widgets.dialog.widget.id}
          {...widgets.dialog}
          widgets={app.widgets}
          onConfirm={widgets.confirm}
          onClose={widgets.close}
        />
      )}
      {keysOpen && <KeysModal onClose={() => setKeysOpen(false)} />}
      {output.urlModalOpen && (
        <UrlModal url={output.obsUrl} onClose={() => output.setUrlModalOpen(false)} />
      )}
    </div>
  );
}
