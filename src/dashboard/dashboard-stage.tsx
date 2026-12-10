import type { Dispatch, SetStateAction } from "react";
import type { EditorWidget, FramePads } from "../shared/index.js";
import type { ElementKind } from "./elements/add-element-menu.js";
import { Stage } from "./stage/stage.js";
import type { SelectedVertex } from "./stage/stage-geometry.js";
import type { EditorAction } from "./state/editor-store.js";
import type { WidgetHistory } from "./state/widget-history.js";
import type { useDashboardPreview } from "./use-dashboard-preview.js";

interface DashboardStageProps {
  widget: EditorWidget;
  pads: FramePads;
  preview: ReturnType<typeof useDashboardPreview>;
  selectedTrackIds: string[];
  selectedVertex: SelectedVertex | null;
  setSelectedVertex: (vertex: SelectedVertex | null) => void;
  paused: boolean;
  widgetHistory?: WidgetHistory;
  setPaused: Dispatch<SetStateAction<boolean>>;
  dispatch: Dispatch<EditorAction>;
  onAddElement: (kind: ElementKind) => void;
}

export function DashboardStage({
  widget,
  pads,
  preview,
  selectedTrackIds,
  selectedVertex,
  setSelectedVertex,
  paused,
  widgetHistory,
  setPaused,
  dispatch,
  onAddElement,
}: DashboardStageProps) {
  return (
    <Stage
      widget={widget.config}
      size={widget.size}
      pads={pads}
      images={preview.images}
      selectedTrackIds={selectedTrackIds}
      selectedVertex={selectedVertex}
      paused={paused}
      history={{
        canUndo: Boolean(widgetHistory?.pending || widgetHistory?.undo.length),
        canRedo: Boolean(!widgetHistory?.pending && widgetHistory?.redo.length),
        step(direction) {
          setSelectedVertex(null);
          dispatch({ type: direction });
        },
      }}
      cleanPreview={preview.cleanPreview}
      bgMode={preview.bgMode}
      bgImageUrl={preview.bgImageUrl}
      onTogglePaused={() => setPaused((prev) => !prev)}
      onToggleClean={() => preview.setCleanPreview((prev) => !prev)}
      onChangeBgMode={preview.handleChangeBgMode}
      onUploadBgImage={(file) => {
        void preview.uploadBgImage(file).then(() => preview.setBgMode("image"));
      }}
      onAddElement={onAddElement}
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
  );
}
