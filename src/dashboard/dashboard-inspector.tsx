import type { Dispatch } from "react";
import { isDecorTrack } from "../shared/index.js";
import styles from "./dashboard-page.module.css";
import { InspectorPanel } from "./inspector-panel.js";
import type { SelectedVertex } from "./stage/stage-geometry.js";
import { selectedWidget } from "./state/editor-project.js";
import type { EditorAction, EditorStoreState } from "./state/editor-store.js";

interface DashboardInspectorProps {
  state: EditorStoreState;
  selectedVertex: SelectedVertex | null;
  setSelectedVertex: (vertex: SelectedVertex | null) => void;
  assetPreviews: React.ComponentProps<typeof InspectorPanel>["assetPreviews"];
  dispatch: Dispatch<EditorAction>;
  appendAssets: React.ComponentProps<typeof InspectorPanel>["onUploadFiles"];
}

export function DashboardInspector({
  state,
  selectedVertex,
  setSelectedVertex,
  assetPreviews,
  dispatch,
  appendAssets,
}: DashboardInspectorProps) {
  const { app } = state;
  const widget = selectedWidget(app);
  const { layers } = widget.config;
  const selected = layers.find((layer) => layer.id === state.selectedLayerIds[0]);
  const selectedTracks = layers
    .filter(isDecorTrack)
    .filter((track) => state.selectedLayerIds.includes(track.id));

  return (
    <div className={styles.inspectorScroll}>
      <InspectorPanel
        size={widget.size}
        atmosphere={selected && !isDecorTrack(selected) ? selected : undefined}
        selectedTrack={selected && isDecorTrack(selected) ? selected : undefined}
        selectedTracks={selectedTracks}
        selectedVertex={selectedVertex}
        clipboards={state.clipboards}
        assetPreviews={assetPreviews}
        onSelectVertex={setSelectedVertex}
        onUpdateTrack={(trackId, patch, record) =>
          dispatch({ type: "updateTrack", trackId, patch, record })
        }
        onBatchUpdateTracks={(updates, record) =>
          dispatch({ type: "batchUpdateTracks", updates, record })
        }
        onRenameEffect={(trackId, effectId, name) =>
          dispatch({ type: "renameEffect", trackId, effectId, name })
        }
        onAddEffect={(trackId, kind, trackIds) =>
          dispatch({ type: "addEffect", trackId, kind, trackIds })
        }
        onUpdateEffects={(patch, record, effectIds) =>
          dispatch({ type: "updateEffects", patch, record, effectIds })
        }
        onToggleEffectsVisible={(effectIds) =>
          dispatch({ type: "toggleEffectsVisible", effectIds })
        }
        onMoveEffectOrder={(trackId, effectId, direction) =>
          dispatch({ type: "moveEffectOrder", trackId, effectId, direction })
        }
        onDuplicateEffect={(trackId, effectId) =>
          dispatch({ type: "duplicateEffect", trackId, effectId })
        }
        onDeleteEffects={(effectIds) => dispatch({ type: "deleteEffectsByIds", effectIds })}
        onCopyEffect={(effect) => dispatch({ type: "copyEffect", effect })}
        onPasteEffect={(scope, effectIds) => dispatch({ type: "pasteEffect", scope, effectIds })}
        onUpdateAtmosphere={(id, patch, record) =>
          dispatch({ type: "updateAtmosphere", id, patch, record })
        }
        onUploadFiles={(files, target) => void appendAssets(files, target)}
      />
    </div>
  );
}
