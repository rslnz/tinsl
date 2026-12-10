import type { WidgetKind } from "@tinsl/shared";
import { type Dispatch, useCallback } from "react";
import {
  buildMoveGroupSnapshot,
  type SelectedVertex,
  translateMoveGroup,
} from "./stage/stage-geometry.js";
import { decorConfig, selectedWidget } from "./state/editor-project.js";
import type { EditorAction, EditorStoreState } from "./state/editor-store.js";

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
    async (files: FileList, target: "effect" | "snow", effectIds?: readonly string[]) => {
      const ids = await uploadFiles(files);
      if (!ids.length) return;

      dispatch({
        type: "appendWidgetAssets",
        widgetId,
        ids,
        effectIds: target === "effect" ? (effectIds ?? []) : undefined,
      });
    },
    [dispatch, uploadFiles, widgetId],
  );
}

export function useSelectionEdits(
  state: EditorStoreState,
  activeTab: WidgetKind,
  selectedVertex: SelectedVertex | null,
  dispatch: Dispatch<EditorAction>,
  setSelectedVertex: (vertex: SelectedVertex | null) => void,
) {
  const { app } = state;
  const decor = decorConfig(app);
  const { size } = selectedWidget(app);
  const deleteSelected = useCallback(() => {
    if (activeTab !== "decor") return;

    if (selectedVertex) {
      const track = decor.tracks.find((t) => t.id === selectedVertex.trackId);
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
  }, [activeTab, decor.tracks, dispatch, selectedVertex, setSelectedVertex]);

  const nudgeSelected = useCallback(
    (dxPx: number, dyPx: number) => {
      if (activeTab !== "decor") return;

      const dx = dxPx / Math.max(1, size.w);
      const dy = dyPx / Math.max(1, size.h);

      if (selectedVertex) {
        const track = decor.tracks.find((t) => t.id === selectedVertex.trackId);
        if (!track?.points) return;
        dispatch({
          type: "updateTrack",
          trackId: track.id,
          patch: { points: nudgePointAt(track.points, selectedVertex.index, dx, dy) },
          record: true,
        });
        return;
      }

      if (state.selectedTrackIds.length === 0) return;
      const snap = buildMoveGroupSnapshot(decor.tracks, state.selectedTrackIds, size.w, size.h);
      if (!snap) return;
      const moved = translateMoveGroup(snap, dx, dy);
      if (moved.length === 0) return;
      dispatch({
        type: "batchUpdateTracks",
        updates: moved.map((m) => ({ trackId: m.trackId, patch: { points: m.points } })),
        record: true,
      });
    },
    [activeTab, size.h, size.w, decor.tracks, dispatch, selectedVertex, state.selectedTrackIds],
  );

  return { deleteSelected, nudgeSelected };
}
