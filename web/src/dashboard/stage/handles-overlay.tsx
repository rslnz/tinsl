import type { DecorTrack, PathPoint, Point2D } from "@tinsl/shared";
import { type PointerEvent, useRef, useState } from "react";
import { FrameHandles } from "./frame-handles.js";
import { PathHandles } from "./path-handles.js";
import styles from "./stage.module.css";
import {
  findLinkedVertices,
  type SelectedVertex,
  snapPathPoint,
  type VertexRef,
} from "./stage-geometry.js";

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
  onSelectTrack: (trackId: string) => void;
  onSelectVertex: (vertex: SelectedVertex | null) => void;
  onUpdateTrack: (trackId: string, patch: Partial<DecorTrack>, record?: boolean) => void;
  onBatchUpdateTracks: (updates: readonly TrackPatchEntry[], record?: boolean) => void;
  onDragStateChange?: (dragging: boolean) => void;
}

interface DragState {
  pointerId: number;
  trackId: string;
  kind: "path" | "corner";
  index: number;
  linked: VertexRef[];
}

function replacePointAt(
  points: readonly PathPoint[],
  index: number,
  x: number,
  y: number,
): PathPoint[] {
  return points.map((pt, i) => (i !== index ? pt : pt[2] ? [x, y, pt[2]] : [x, y]));
}

function buildLinkedTrackUpdates(
  tracks: readonly DecorTrack[],
  targets: readonly VertexRef[],
  x: number,
  y: number,
): TrackPatchEntry[] {
  const byTrack = new Map<string, number[]>();
  for (const ref of targets) {
    const list = byTrack.get(ref.trackId) ?? [];
    list.push(ref.index);
    byTrack.set(ref.trackId, list);
  }

  const updates: TrackPatchEntry[] = [];
  for (const [trackId, indices] of byTrack) {
    const track = tracks.find((t) => t.id === trackId);
    if (!track?.points) continue;
    let nextPts = track.points;
    for (const idx of indices) {
      nextPts = replacePointAt(nextPts, idx, x, y);
    }
    updates.push({ trackId, patch: { points: nextPts } });
  }
  return updates;
}

export function HandlesOverlay({
  tracks,
  selectedTrackIds,
  selectedVertex,
  frameW,
  frameH,
  onSelectTrack,
  onSelectVertex,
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
    const targets: VertexRef[] = bypass
      ? [{ trackId: drag.trackId, index: drag.index }]
      : drag.linked;
    const snap = snapPathPoint(rawX, rawY, frameW, frameH, tracks, targets, bypass);
    setGuides(record ? { x: null, y: null } : { x: snap.guideX, y: snap.guideY });

    const updates = buildLinkedTrackUpdates(tracks, targets, snap.x, snap.y);
    if (updates.length === 1 && updates[0]) {
      onUpdateTrack(updates[0].trackId, updates[0].patch, record);
    } else if (updates.length > 1) {
      onBatchUpdateTracks(updates, record);
    }
  };

  const applyDrag = (e: PointerEvent<SVGSVGElement>, record: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const [rawX, rawY] = pointerToNorm(e.clientX, e.clientY);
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
    const linked =
      kind === "path" && !e.altKey
        ? findLinkedVertices(tracks, trackId, index)
        : [{ trackId, index }];
    dragRef.current = { pointerId: e.pointerId, trackId, kind, index, linked };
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
    const newIndex = afterIndex + 1;
    const next = [...pts];
    next.splice(newIndex, 0, [nx, ny]);
    onUpdateTrack(track.id, { points: next }, false);
    onSelectVertex({ trackId: track.id, index: newIndex });
    svgRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      trackId: track.id,
      kind: "path",
      index: newIndex,
      linked: [{ trackId: track.id, index: newIndex }],
    };
    onDragStateChange?.(true);
  };

  const toggleSharpCorner = (track: DecorTrack, idx: number) => {
    const pts = track.points ?? [];
    const pt = pts[idx];
    if (!pt) return;
    const next: PathPoint[] = pts.map((p, i) =>
      i !== idx ? p : p[2] ? [p[0], p[1]] : [p[0], p[1], 1],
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

  const handleBackgroundPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    if (e.shiftKey && selectedTrackIds.length === 1) {
      const track = tracks.find((t) => t.id === selectedTrackIds[0]);
      if (track?.kind === "path" && track.points) {
        const [rawX, rawY] = pointerToNorm(e.clientX, e.clientY);
        const snap = snapPathPoint(rawX, rawY, frameW, frameH, tracks, [], e.altKey);
        const next: PathPoint[] = [...track.points, [snap.x, snap.y]];
        onUpdateTrack(track.id, { points: next }, true);
        onSelectVertex({ trackId: track.id, index: next.length - 1 });
        return;
      }
    }
    if (selectedVertex) onSelectVertex(null);
  };

  const endDrag = (e: PointerEvent<SVGSVGElement>) => {
    if (dragRef.current?.pointerId !== e.pointerId) return;
    applyDrag(e, true);
    dragRef.current = null;
    onDragStateChange?.(false);
  };

  const selectedSet = new Set(selectedTrackIds);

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

      {tracks.map((track) => {
        if (track.visible === false || !selectedSet.has(track.id)) return null;
        if (track.kind === "path") {
          return (
            <PathHandles
              key={track.id}
              track={track}
              allTracks={tracks}
              frameW={frameW}
              frameH={frameH}
              selectedVertex={selectedVertex}
              onStartDrag={(e, idx) => startDrag(e, track.id, "path", idx)}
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
