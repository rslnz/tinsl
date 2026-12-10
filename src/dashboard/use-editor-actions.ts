import { type Dispatch, useCallback } from "react";
import { isDecorTrack } from "../shared/index.js";
import {
  buildMoveGroupSnapshot,
  type SelectedVertex,
  translateMoveGroup,
} from "./stage/stage-geometry.js";
import { selectedWidget } from "./state/editor-project.js";
import type { EditorAction, EditorStoreState } from "./state/editor-store.js";
import type { AssetTarget } from "./state/widget-assets.js";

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

export function useAppendAssets(
  widgetId: string,
  uploadFiles: (files: FileList) => Promise<string[]>,
  dispatch: Dispatch<EditorAction>,
) {
  return useCallback(
    async (files: FileList, target: AssetTarget) => {
      const ids = await uploadFiles(files);
      if (!ids.length) return;

      dispatch({
        type: "appendWidgetAssets",
        widgetId,
        ids,
        target,
      });
    },
    [dispatch, uploadFiles, widgetId],
  );
}

export function useSelectionEdits(
  state: EditorStoreState,
  selectedVertex: SelectedVertex | null,
  dispatch: Dispatch<EditorAction>,
  setSelectedVertex: (vertex: SelectedVertex | null) => void,
) {
  const { app } = state;
  const { size, config } = selectedWidget(app);
  const deleteSelected = useCallback(() => {
    if (selectedVertex) {
      const track = config.layers.filter(isDecorTrack).find((t) => t.id === selectedVertex.trackId);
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
  }, [config.layers, dispatch, selectedVertex, setSelectedVertex]);

  const nudgeSelected = useCallback(
    (dxPx: number, dyPx: number) => {
      const dx = dxPx / Math.max(1, size.w);
      const dy = dyPx / Math.max(1, size.h);

      if (selectedVertex) {
        const track = config.layers
          .filter(isDecorTrack)
          .find((t) => t.id === selectedVertex.trackId);
        if (!track?.points) return;
        dispatch({
          type: "updateTrack",
          trackId: track.id,
          patch: { points: nudgePointAt(track.points, selectedVertex.index, dx, dy) },
          record: true,
        });
        return;
      }

      if (state.selectedLayerIds.length === 0) return;
      const snap = buildMoveGroupSnapshot(
        config.layers.filter(isDecorTrack),
        state.selectedLayerIds,
        size.w,
        size.h,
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
    [size.h, size.w, config.layers, dispatch, selectedVertex, state.selectedLayerIds],
  );

  return { deleteSelected, nudgeSelected };
}
