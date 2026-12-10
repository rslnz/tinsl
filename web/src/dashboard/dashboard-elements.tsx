import type { Dispatch } from "react";
import type { ElementKind } from "./elements/add-element-menu.js";
import { ElementsCard } from "./elements-card.js";
import { selectedWidget } from "./state/editor-project.js";
import type { EditorAction, EditorStoreState } from "./state/editor-store.js";

interface DashboardElementsProps {
  state: EditorStoreState;
  onAddElement: (kind: ElementKind) => void;
  clearVertex: () => void;
  dispatch: Dispatch<EditorAction>;
}

export function DashboardElements({
  state,
  onAddElement,
  clearVertex,
  dispatch,
}: DashboardElementsProps) {
  const { layers } = selectedWidget(state.app).config;

  return (
    <ElementsCard
      layers={layers}
      selectedLayerIds={state.selectedLayerIds}
      onSelectTrack={(trackId, multi) => {
        clearVertex();
        dispatch({ type: "selectTrack", trackId, multi });
      }}
      onAddElement={onAddElement}
      onToggleTrackVisible={(trackId, visible) =>
        dispatch({ type: "updateLayer", id: trackId, patch: { visible } })
      }
      onRenameTrack={(trackId, name) =>
        dispatch({
          type: "updateLayer",
          id: trackId,
          patch: { name: name || undefined },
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
