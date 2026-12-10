import type { RefObject } from "react";
import type { DecorTrack } from "../../shared/index.js";
import { FrameHandles } from "./frame-handles.js";
import { GroupBoundsFrame, GroupTransformBox } from "./group-transform-box.js";
import { PathHandles } from "./path-handles.js";
import styles from "./stage.module.css";
import type { SelectedVertex } from "./stage-geometry.js";
import { UnselectedPaths } from "./unselected-paths.js";
import { useHandleDrag } from "./use-handle-drag.js";

export interface TrackPatchEntry {
  trackId: string;
  patch: Partial<DecorTrack>;
}

export interface HandlesOverlayProps {
  tracks: readonly DecorTrack[];
  selectedTrackIds: readonly string[];
  selectedVertex: SelectedVertex | null;
  frameW: number;
  frameH: number;
  viewportRef?: RefObject<HTMLDivElement | null>;
  onSelectTrack: (trackId: string, multi?: boolean) => void;
  onSelectTracks: (trackIds: readonly string[], additive?: boolean) => void;
  onSelectVertex: (vertex: SelectedVertex | null) => void;
  onClearSelection: () => void;
  onUpdateTrack: (trackId: string, patch: Partial<DecorTrack>, record?: boolean) => void;
  onBatchUpdateTracks: (updates: readonly TrackPatchEntry[], record?: boolean) => void;
  onDragStateChange?: (dragging: boolean) => void;
}

export function HandlesOverlay(props: HandlesOverlayProps) {
  const { tracks, selectedTrackIds, selectedVertex, frameW, frameH } = props;
  const drag = useHandleDrag(props);

  const selectedSet = new Set(selectedTrackIds);
  const selectedPathTracks = tracks.filter(
    (t) => t.visible !== false && selectedSet.has(t.id) && t.kind === "path",
  );
  const unselectedPathTracks = tracks.filter(
    (t) => t.visible !== false && !selectedSet.has(t.id) && t.kind === "path",
  );
  const showGroupBox = selectedPathTracks.length >= 2;
  const groupTrackIds = selectedPathTracks.map((t) => t.id);

  return (
    <svg
      ref={drag.svgRef}
      className={styles.handlesSvg}
      viewBox={`0 0 ${frameW} ${frameH}`}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={drag.handleBackgroundPointerDown}
      onPointerMove={(e) => drag.applyDrag(e, false)}
      onPointerUp={drag.endDrag}
      onPointerCancel={drag.endDrag}
    >
      <title>Element geometry handles</title>
      {drag.guides.x !== null ? (
        <line
          x1={drag.guides.x * frameW}
          y1={0}
          x2={drag.guides.x * frameW}
          y2={frameH}
          stroke="var(--accent)"
          strokeWidth={1}
          strokeDasharray="4 4"
        />
      ) : null}
      {drag.guides.y !== null ? (
        <line
          x1={0}
          y1={drag.guides.y * frameH}
          x2={frameW}
          y2={drag.guides.y * frameH}
          stroke="var(--accent)"
          strokeWidth={1}
          strokeDasharray="4 4"
        />
      ) : null}

      {showGroupBox ? (
        <GroupBoundsFrame tracks={selectedPathTracks} frameW={frameW} frameH={frameH} />
      ) : null}

      {unselectedPathTracks.length > 0 ? (
        <UnselectedPaths
          tracks={unselectedPathTracks}
          frameW={frameW}
          frameH={frameH}
          onPointerDownTrack={drag.handleUnselectedTrackPointerDown}
        />
      ) : null}

      {showGroupBox ? (
        <GroupTransformBox
          tracks={selectedPathTracks}
          frameW={frameW}
          frameH={frameH}
          rotateAngleDeg={drag.rotateAngleDeg}
          onPointerDownTrack={(e, trackId) =>
            drag.handleGroupTrackPointerDown(e, trackId, groupTrackIds)
          }
          onStartResize={(e, handle) => drag.startResizeTracks(e, groupTrackIds, handle)}
          onStartRotate={(e) => drag.startRotateTracks(e, groupTrackIds)}
        />
      ) : null}

      {tracks.map((track) => {
        if (track.visible === false || !selectedSet.has(track.id)) return null;
        if (track.kind === "path" && !showGroupBox) {
          return (
            <PathHandles
              key={track.id}
              track={track}
              frameW={frameW}
              frameH={frameH}
              selectedVertex={selectedVertex}
              rotateAngleDeg={drag.rotateAngleDeg}
              onStartDrag={(e, idx) => drag.startDrag(e, track.id, "path", idx)}
              onStartMoveTrack={(e) => drag.startMoveTracks(e, [track.id])}
              onStartResizeTrack={(e, handle) => drag.startResizeTracks(e, [track.id], handle)}
              onStartRotateTrack={(e) => drag.startRotateTracks(e, [track.id])}
              onInsertAndDrag={(e, segIdx, nx, ny) =>
                drag.insertAndDragPoint(e, track, segIdx, nx, ny)
              }
              onToggleSharp={(idx) => drag.toggleSharpCorner(track, idx)}
              onRemove={(idx) => drag.removePathPoint(track, idx)}
            />
          );
        }

        if (track.kind === "edges") {
          return (
            <FrameHandles
              key={track.id}
              track={track}
              frameW={frameW}
              frameH={frameH}
              onStartDrag={(e, idx) => drag.startDrag(e, track.id, "corner", idx)}
            />
          );
        }

        return null;
      })}

      {drag.marquee ? (
        <rect
          x={drag.marquee.minX * frameW}
          y={drag.marquee.minY * frameH}
          width={Math.max(1, (drag.marquee.maxX - drag.marquee.minX) * frameW)}
          height={Math.max(1, (drag.marquee.maxY - drag.marquee.minY) * frameH)}
          fill="rgba(232,122,53,0.1)"
          stroke="var(--accent)"
          strokeWidth={1}
          strokeDasharray="3 3"
          pointerEvents="none"
        />
      ) : null}
    </svg>
  );
}
