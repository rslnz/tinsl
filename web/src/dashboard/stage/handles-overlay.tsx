import type { DecorTrack, PathPoint, Point2D } from "@tinsl/shared";
import { type PointerEvent, useRef, useState } from "react";
import { FrameHandles } from "./frame-handles.js";
import { GroupTransformBox } from "./group-transform-box.js";
import { PathHandles } from "./path-handles.js";
import styles from "./stage.module.css";
import {
  buildMoveGroupSnapshot,
  type MoveGroupSnapshot,
  type ResizeHandle,
  type SelectedVertex,
  scaleMoveGroup,
  snapPathPoint,
  translateMoveGroup,
} from "./stage-geometry.js";
import { UnselectedPaths } from "./unselected-paths.js";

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
  onSelectTrack: (trackId: string, multi?: boolean) => void;
  onSelectVertex: (vertex: SelectedVertex | null) => void;
  onClearSelection: () => void;
  onUpdateTrack: (trackId: string, patch: Partial<DecorTrack>, record?: boolean) => void;
  onBatchUpdateTracks: (updates: readonly TrackPatchEntry[], record?: boolean) => void;
  onDragStateChange?: (dragging: boolean) => void;
}

interface DragState {
  pointerId: number;
  trackId: string;
  kind: "path" | "corner" | "move" | "resize";
  index: number;
  startNorm?: Point2D;
  moveSnapshot?: MoveGroupSnapshot;
  resizeHandle?: ResizeHandle;
}

function replacePointAt(
  points: readonly PathPoint[],
  index: number,
  x: number,
  y: number,
): PathPoint[] {
  return points.map((pt, i) => (i !== index ? pt : pt[2] ? [x, y, pt[2]] : [x, y]));
}

function withInheritedSharpness(x: number, y: number, sharpness?: number): PathPoint {
  return sharpness && sharpness > 0 ? [x, y, sharpness] : [x, y];
}

function resolveExtendSide(
  track: DecorTrack,
  selectedVertex: SelectedVertex | null,
): "start" | "end" | null {
  if (track.kind !== "path" || !track.points) return null;
  const selIdx = selectedVertex?.trackId === track.id ? selectedVertex.index : null;
  if (selIdx === null || selIdx === track.points.length - 1) return "end";
  return selIdx === 0 ? "start" : null;
}

export function HandlesOverlay({
  tracks,
  selectedTrackIds,
  selectedVertex,
  frameW,
  frameH,
  onSelectTrack,
  onSelectVertex,
  onClearSelection,
  onUpdateTrack,
  onBatchUpdateTracks,
  onDragStateChange,
}: HandlesOverlayProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });

  const pointerToNorm = (clientX: number, clientY: number): Point2D => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width < 1 || rect.height < 1) return [0.5, 0.5];
    return [(clientX - rect.left) / rect.width, (clientY - rect.top) / rect.height];
  };

  const applyPathDrag = (
    drag: DragState,
    rawX: number,
    rawY: number,
    bypass: boolean,
    record: boolean,
  ) => {
    const target = { trackId: drag.trackId, index: drag.index };
    const snap = snapPathPoint(rawX, rawY, frameW, frameH, tracks, [target], bypass);
    setGuides(record ? { x: null, y: null } : { x: snap.guideX, y: snap.guideY });

    const track = tracks.find((t) => t.id === drag.trackId);
    if (!track?.points) return;

    onUpdateTrack(
      drag.trackId,
      { points: replacePointAt(track.points, drag.index, snap.x, snap.y) },
      record,
    );
  };

  const commitUpdates = (updates: readonly TrackPatchEntry[], record: boolean) => {
    if (updates.length === 1 && updates[0]) {
      onUpdateTrack(updates[0].trackId, updates[0].patch, record);
    } else if (updates.length > 1) {
      onBatchUpdateTracks(updates, record);
    }
  };

  const applyMoveDrag = (drag: DragState, rawX: number, rawY: number, record: boolean) => {
    if (!drag.startNorm || !drag.moveSnapshot) return;
    const moved = translateMoveGroup(
      drag.moveSnapshot,
      rawX - drag.startNorm[0],
      rawY - drag.startNorm[1],
    );
    commitUpdates(
      moved.map((m) => ({ trackId: m.trackId, patch: { points: m.points } })),
      record,
    );
  };

  const applyResizeDrag = (
    drag: DragState,
    rawX: number,
    rawY: number,
    keepAspect: boolean,
    record: boolean,
  ) => {
    if (!drag.moveSnapshot || !drag.resizeHandle) return;
    const scaled = scaleMoveGroup(
      drag.moveSnapshot,
      drag.resizeHandle,
      rawX,
      rawY,
      frameW,
      frameH,
      keepAspect,
    );
    commitUpdates(
      scaled.map((m) => ({ trackId: m.trackId, patch: { points: m.points } })),
      record,
    );
  };

  const applyDrag = (e: PointerEvent<SVGSVGElement>, record: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const [rawX, rawY] = pointerToNorm(e.clientX, e.clientY);
    if (drag.kind === "move") {
      applyMoveDrag(drag, rawX, rawY, record);
      return;
    }
    if (drag.kind === "resize") {
      applyResizeDrag(drag, rawX, rawY, e.shiftKey, record);
      return;
    }
    if (drag.kind === "path") {
      applyPathDrag(drag, rawX, rawY, e.altKey, record);
      return;
    }

    const track = tracks.find((t) => t.id === drag.trackId);
    if (!track) return;
    const cx = Number(Math.max(0, Math.min(1, rawX)).toFixed(4));
    const cy = Number(Math.max(0, Math.min(1, rawY)).toFixed(4));
    const cur: Point2D[] =
      track.corners?.length === 4
        ? track.corners.map((c) => [...c] as Point2D)
        : [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ];
    cur[drag.index] = [cx, cy];
    onUpdateTrack(track.id, { corners: cur }, record);
  };

  const startDrag = (
    e: PointerEvent<SVGElement>,
    trackId: string,
    kind: "path" | "corner",
    index: number,
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();

    if (!selectedTrackIds.includes(trackId)) onSelectTrack(trackId);
    if (kind === "path") onSelectVertex({ trackId, index });

    svgRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = { pointerId: e.pointerId, trackId, kind, index };
    onDragStateChange?.(true);
  };

  const startMoveTracks = (e: PointerEvent<SVGElement>, trackIds: readonly string[]) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (selectedVertex) onSelectVertex(null);
    const moveSnapshot = buildMoveGroupSnapshot(tracks, trackIds, frameW, frameH);
    if (!moveSnapshot) return;
    svgRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      trackId: trackIds[0] ?? "",
      kind: "move",
      index: -1,
      startNorm: pointerToNorm(e.clientX, e.clientY),
      moveSnapshot,
    };
    onDragStateChange?.(true);
  };

  const startResizeTracks = (
    e: PointerEvent<SVGElement>,
    trackIds: readonly string[],
    handle: ResizeHandle,
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (selectedVertex) onSelectVertex(null);
    const moveSnapshot = buildMoveGroupSnapshot(tracks, trackIds, frameW, frameH);
    if (!moveSnapshot) return;
    svgRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      trackId: trackIds[0] ?? "",
      kind: "resize",
      index: -1,
      moveSnapshot,
      resizeHandle: handle,
    };
    onDragStateChange?.(true);
  };

  const insertAndDragPoint = (
    e: PointerEvent<SVGElement>,
    track: DecorTrack,
    afterIndex: number,
    nx: number,
    ny: number,
  ) => {
    const pts = track.points ?? [];
    const a = pts[afterIndex];
    const b = pts[(afterIndex + 1) % pts.length];
    const avgSharp = Number((((a?.[2] ?? 0) + (b?.[2] ?? 0)) / 2).toFixed(2));
    const newIndex = afterIndex + 1;
    const next = [...pts];
    next.splice(newIndex, 0, withInheritedSharpness(nx, ny, avgSharp));
    onUpdateTrack(track.id, { points: next }, false);
    onSelectVertex({ trackId: track.id, index: newIndex });
    svgRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      trackId: track.id,
      kind: "path",
      index: newIndex,
    };
    onDragStateChange?.(true);
  };

  const toggleSharpCorner = (track: DecorTrack, idx: number) => {
    const pts = track.points ?? [];
    const pt = pts[idx];
    if (!pt) return;
    const isSharp = (pt[2] ?? 0) >= 0.99;
    const next: PathPoint[] = pts.map((p, i) =>
      i !== idx ? p : isSharp ? [p[0], p[1]] : [p[0], p[1], 1],
    );
    onUpdateTrack(track.id, { points: next }, true);
  };

  const removePathPoint = (track: DecorTrack, idx: number) => {
    const pts = track.points ?? [];
    if (pts.length <= 2) return;
    onUpdateTrack(track.id, { points: pts.filter((_, i) => i !== idx) }, true);
    if (selectedVertex?.trackId === track.id) {
      onSelectVertex(null);
    }
  };

  const appendPointAtPointer = (e: PointerEvent<SVGSVGElement>): boolean => {
    if (!e.shiftKey || selectedTrackIds.length !== 1) return false;
    const track = tracks.find((t) => t.id === selectedTrackIds[0]);
    const side = track ? resolveExtendSide(track, selectedVertex) : null;
    if (!track?.points || !side) return false;

    const pts = track.points;
    const prepend = side === "start";
    const sourcePt = prepend ? pts[0] : pts[pts.length - 1];
    const [rawX, rawY] = pointerToNorm(e.clientX, e.clientY);
    const snap = snapPathPoint(rawX, rawY, frameW, frameH, tracks, [], e.altKey);
    const newPt = withInheritedSharpness(snap.x, snap.y, sourcePt?.[2]);
    const next: PathPoint[] = prepend ? [newPt, ...pts] : [...pts, newPt];

    onUpdateTrack(track.id, { points: next }, true);
    onSelectVertex({ trackId: track.id, index: prepend ? 0 : next.length - 1 });
    return true;
  };

  const handleBackgroundPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 || appendPointAtPointer(e)) return;
    if (selectedVertex) {
      onSelectVertex(null);
      return;
    }
    if (selectedTrackIds.length > 0) onClearSelection();
  };

  const endDrag = (e: PointerEvent<SVGSVGElement>) => {
    if (dragRef.current?.pointerId !== e.pointerId) return;
    applyDrag(e, true);
    dragRef.current = null;
    onDragStateChange?.(false);
  };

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
      ref={svgRef}
      className={styles.handlesSvg}
      viewBox={`0 0 ${frameW} ${frameH}`}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={handleBackgroundPointerDown}
      onPointerMove={(e) => applyDrag(e, false)}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <title>Element geometry handles</title>
      {guides.x !== null ? (
        <line
          x1={guides.x * frameW}
          y1={0}
          x2={guides.x * frameW}
          y2={frameH}
          stroke="var(--accent)"
          strokeWidth={1}
          strokeDasharray="4 4"
        />
      ) : null}
      {guides.y !== null ? (
        <line
          x1={0}
          y1={guides.y * frameH}
          x2={frameW}
          y2={guides.y * frameH}
          stroke="var(--accent)"
          strokeWidth={1}
          strokeDasharray="4 4"
        />
      ) : null}

      {unselectedPathTracks.length > 0 ? (
        <UnselectedPaths
          tracks={unselectedPathTracks}
          frameW={frameW}
          frameH={frameH}
          onSelectTrack={(trackId, multi) => {
            onSelectVertex(null);
            onSelectTrack(trackId, multi);
          }}
        />
      ) : null}

      {showGroupBox ? (
        <GroupTransformBox
          tracks={selectedPathTracks}
          frameW={frameW}
          frameH={frameH}
          onStartMove={(e) => startMoveTracks(e, groupTrackIds)}
          onStartResize={(e, handle) => startResizeTracks(e, groupTrackIds, handle)}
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
              onStartDrag={(e, idx) => startDrag(e, track.id, "path", idx)}
              onStartMoveTrack={(e) => startMoveTracks(e, [track.id])}
              onStartResizeTrack={(e, handle) => startResizeTracks(e, [track.id], handle)}
              onInsertAndDrag={(e, segIdx, nx, ny) => insertAndDragPoint(e, track, segIdx, nx, ny)}
              onToggleSharp={(idx) => toggleSharpCorner(track, idx)}
              onRemove={(idx) => removePathPoint(track, idx)}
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
              onStartDrag={(e, idx) => startDrag(e, track.id, "corner", idx)}
            />
          );
        }
        return null;
      })}
    </svg>
  );
}
