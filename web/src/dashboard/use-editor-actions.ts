import type { WidgetKind } from "@tinsl/shared";
import { type Dispatch, useCallback } from "react";
import {
  buildMoveGroupSnapshot,
  type SelectedVertex,
  translateMoveGroup,
} from "./stage/stage-geometry.js";
import { decorConfig, snowConfig } from "./state/editor-project.js";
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

function buildAppendedPoolOrder(
  shapes: readonly string[] | undefined,
  defaultShape: string,
  assets: readonly string[] | undefined,
  existingOrder: readonly string[] | undefined,
  newTokens: readonly string[],
): string[] {
  const safeAssets = assets ?? [];
  const safeShapes = shapes ?? (safeAssets.length ? [] : [defaultShape]);
  const baseOrder = existingOrder ?? [
    ...safeShapes.map((s) => `s:${s}`),
    ...safeAssets.map((a) => `a:${a}`),
  ];
  return [...baseOrder, ...newTokens];
}

export function useAppendAssets(
  app: EditorStoreState["app"],
  uploadFiles: (files: FileList) => Promise<string[]>,
  dispatch: Dispatch<EditorAction>,
) {
  const decor = decorConfig(app);
  const snow = snowConfig(app);

  return useCallback(
    async (files: FileList, target: "effect" | "snow", effectIds?: readonly string[]) => {
      const addedIds = await uploadFiles(files);
      if (!addedIds.length) return;
      const tokens = addedIds.map((id) => `a:${id}`);

      if (target === "snow") {
        dispatch({
          type: "updateAtmosphere",
          patch: {
            assets: [...(snow.assets ?? []), ...addedIds],
            poolOrder: buildAppendedPoolOrder(
              snow.flakeShapes,
              "dot",
              snow.assets,
              snow.poolOrder,
              tokens,
            ),
          },
          record: true,
        });
        return;
      }

      const targetEff = effectIds?.[0]
        ? decor.tracks.flatMap((t) => t.effects).find((e) => e.id === effectIds[0])
        : undefined;
      if (!targetEff) return;
      dispatch({
        type: "updateEffects",
        effectIds,
        patch: {
          assets: [...(targetEff.assets ?? []), ...addedIds],
          poolOrder: buildAppendedPoolOrder(
            targetEff.bulbShapes,
            "classic",
            targetEff.assets,
            targetEff.poolOrder,
            tokens,
          ),
        },
        record: true,
      });
    },
    [decor.tracks, dispatch, snow, uploadFiles],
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

      const dx = dxPx / Math.max(1, app.size.w);
      const dy = dyPx / Math.max(1, app.size.h);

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
      const snap = buildMoveGroupSnapshot(
        decor.tracks,
        state.selectedTrackIds,
        app.size.w,
        app.size.h,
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
    [
      activeTab,
      app.size.h,
      app.size.w,
      decor.tracks,
      dispatch,
      selectedVertex,
      state.selectedTrackIds,
    ],
  );

  return { deleteSelected, nudgeSelected };
}
