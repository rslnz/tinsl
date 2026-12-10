import type { WidgetKind } from "@tinsl/shared";
import type { Dispatch } from "react";
import styles from "./dashboard-page.module.css";
import { ElementsCard } from "./elements-card.js";
import { InspectorPanel } from "./inspector-panel.js";
import type { SelectedVertex } from "./stage/stage-geometry.js";
import { decorConfig, snowConfig } from "./state/editor-project.js";
import type { EditorAction, EditorStoreState } from "./state/editor-store.js";

interface DashboardInspectorProps {
  state: EditorStoreState;
  activeTab: WidgetKind;
  selectedVertex: SelectedVertex | null;
  setSelectedVertex: (vertex: SelectedVertex | null) => void;
  assetPreviews: React.ComponentProps<typeof InspectorPanel>["assetPreviews"];
  dispatch: Dispatch<EditorAction>;
  appendAssets: React.ComponentProps<typeof InspectorPanel>["onUploadFiles"];
}

export function DashboardInspector({
  state,
  activeTab,
  selectedVertex,
  setSelectedVertex,
  assetPreviews,
  dispatch,
  appendAssets,
}: DashboardInspectorProps) {
  const { app } = state;
  const decor = decorConfig(app);
  const snow = snowConfig(app);
  const selectedTracks = decor.tracks.filter((t) => state.selectedTrackIds.includes(t.id));
  const selectedTrack = selectedTracks[0];

  return (
    <>
      <div className={styles.panelTop}>
        <ElementsCard
          activeTab={activeTab}
          tracks={decor.tracks}
          selectedTrackIds={state.selectedTrackIds}
          onSelectTrack={(trackId, multi) => {
            setSelectedVertex(null);
            dispatch({ type: "selectTrack", trackId, multi });
          }}
          onAddTrack={(preset) => dispatch({ type: "addTrack", preset })}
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
          onMoveTrack={(trackId, direction) => dispatch({ type: "moveTrack", trackId, direction })}
        />
      </div>

      <div className={styles.inspectorScroll}>
        <InspectorPanel
          activeTab={activeTab}
          size={app.size}
          snowWidget={snow}
          selectedTrack={selectedTrack}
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
          onUpdateAtmosphere={(patch, record) =>
            dispatch({ type: "updateAtmosphere", patch, record })
          }
          onUploadFiles={(files, target, effectIds) =>
            void appendAssets?.(files, target, effectIds)
          }
        />
      </div>
    </>
  );
}
