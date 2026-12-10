import type { WidgetKind } from "@tinsl/shared";
import type { Dispatch } from "react";
import { ElementsCard } from "./elements-card.js";
import { decorConfig } from "./state/editor-project.js";
import type { EditorAction, EditorStoreState } from "./state/editor-store.js";

interface DashboardElementsProps {
  state: EditorStoreState;
  activeTab: WidgetKind;
  clearVertex: () => void;
  dispatch: Dispatch<EditorAction>;
}

export function DashboardElements({
  state,
  activeTab,
  clearVertex,
  dispatch,
}: DashboardElementsProps) {
  const decor = decorConfig(state.app);

  return (
    <ElementsCard
      activeTab={activeTab}
      tracks={decor.tracks}
      selectedTrackIds={state.selectedTrackIds}
      onSelectTrack={(trackId, multi) => {
        clearVertex();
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
  );
}
