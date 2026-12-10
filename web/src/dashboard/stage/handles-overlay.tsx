import type { DecorTrack, PathPoint, Point2D } from "@tinsl/shared";
import { type PointerEvent, type RefObject, useEffect, useRef, useState } from "react";
import { FrameHandles } from "./frame-handles.js";
import { GroupBoundsFrame, GroupTransformBox } from "./group-transform-box.js";
import { PathHandles } from "./path-handles.js";
import styles from "./stage.module.css";
import {
  type AxisSnapLock,
  buildMoveGroupSnapshot,
  findTracksInRect,
  type GroupBounds,
  type MoveGroupSnapshot,
  type ResizeHandle,
  rotateMoveGroup,
  type SelectedVertex,
  scaleMoveGroup,
  snapMoveDelta,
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
  viewportRef?: RefObject<HTMLDivElement | null>;
  onSelectTrack: (trackId: string, multi?: boolean) => void;
  onSelectTracks: (trackIds: readonly string[], additive?: boolean) => void;
  onSelectVertex: (vertex: SelectedVertex | null) => void;
  onClearSelection: () => void;
  onUpdateTrack: (trackId: string, patch: Partial<DecorTrack>, record?: boolean) => void;
  onBatchUpdateTracks: (updates: readonly TrackPatchEntry[], record?: boolean) => void;
  onDragStateChange?: (dragging: boolean) => void;
}

const DRAG_THRESHOLD_PX = 3;

interface DragState {
  pointerId: number;
  trackId: string;
  kind: "path" | "corner" | "move" | "resize" | "rotate" | "marquee";
  index: number;
  startNorm?: Point2D;
  startClient?: Point2D;
  startPt?: Point2D;
  startAngle?: number;
  moved?: boolean;
  hasMovedX?: boolean;
  hasMovedY?: boolean;
  snapLockX?: AxisSnapLock | null;
  snapLockY?: AxisSnapLock | null;
  snapGuideX?: number | null;
  snapGuideY?: number | null;
  additive?: boolean;
  clickAction?: { kind: "focus" | "toggle"; trackId: string };
  moveSnapshot?: MoveGroupSnapshot;
  resizeHandle?: ResizeHandle;
}

function resolveDragGuides(
  drag: DragState,
  movedX: boolean,
  movedY: boolean,
  guideX: number | null,
  guideY: number | null,
  record: boolean,
): { x: number | null; y: number | null } {
  if (movedX) drag.hasMovedX = true;
  if (movedY) drag.hasMovedY = true;
  if (record) return { x: null, y: null };
  return {
    x: drag.hasMovedX ? guideX : null,
    y: drag.hasMovedY ? guideY : null,
  };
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
  viewportRef,
  onSelectTrack,
  onSelectTracks,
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
  const [marquee, setMarquee] = useState<GroupBounds | null>(null);
  const [rotateAngleDeg, setRotateAngleDeg] = useState<number | null>(null);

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
    const snap = snapPathPoint(
      rawX,
      rawY,
      frameW,
      frameH,
      tracks,
      [target],
      bypass,
      drag.snapGuideX ?? null,
      drag.snapGuideY ?? null,
    );
    drag.snapGuideX = snap.guideX;
    drag.snapGuideY = snap.guideY;
    const movedX = !drag.startPt || Math.abs(snap.x - drag.startPt[0]) > 1e-4;
    const movedY = !drag.startPt || Math.abs(snap.y - drag.startPt[1]) > 1e-4;
    setGuides(resolveDragGuides(drag, movedX, movedY, snap.guideX, snap.guideY, record));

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

  const applyMoveDrag = (
    drag: DragState,
    rawX: number,
    rawY: number,
    bypass: boolean,
    record: boolean,
  ) => {
    if (!drag.startNorm || !drag.moveSnapshot) return;
    const snap = snapMoveDelta(
      drag.moveSnapshot,
      rawX - drag.startNorm[0],
      rawY - drag.startNorm[1],
      frameW,
      frameH,
      bypass,
      drag.snapLockX ?? null,
      drag.snapLockY ?? null,
    );
    drag.snapLockX = snap.lockX;
    drag.snapLockY = snap.lockY;
    setGuides(
      resolveDragGuides(
        drag,
        Math.abs(snap.dx) > 1e-4,
        Math.abs(snap.dy) > 1e-4,
        snap.guideX,
        snap.guideY,
        record,
      ),
    );
    const moved = translateMoveGroup(drag.moveSnapshot, snap.dx, snap.dy);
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

  const checkThreshold = (drag: DragState, clientX: number, clientY: number): boolean => {
    if (drag.moved) return true;
    if (!drag.startClient) return true;
    const dist = Math.hypot(clientX - drag.startClient[0], clientY - drag.startClient[1]);
    if (dist < DRAG_THRESHOLD_PX) return false;
    drag.moved = true;
    if (drag.kind === "move" || drag.kind === "path") onDragStateChange?.(true);
    return true;
  };

  const buildMarqueeRect = (start: Point2D, rawX: number, rawY: number): GroupBounds => ({
    minX: Math.min(start[0], rawX),
    maxX: Math.max(start[0], rawX),
    minY: Math.min(start[1], rawY),
    maxY: Math.max(start[1], rawY),
  });

  const applyRotateDrag = (
    drag: DragState,
    rawX: number,
    rawY: number,
    snap15: boolean,
    record: boolean,
  ) => {
    if (!drag.moveSnapshot || drag.startAngle === undefined) return;
    const cx = ((drag.moveSnapshot.bounds.minX + drag.moveSnapshot.bounds.maxX) / 2) * frameW;
    const cy = ((drag.moveSnapshot.bounds.minY + drag.moveSnapshot.bounds.maxY) / 2) * frameH;
    let delta = Math.atan2(rawY * frameH - cy, rawX * frameW - cx) - drag.startAngle;
    if (snap15) {
      const step = Math.PI / 12;
      delta = Math.round(delta / step) * step;
    }
    const deg = Math.round(((delta * 180) / Math.PI + 360) % 360);
    setRotateAngleDeg(record ? null : deg === 360 ? 0 : deg);
    const rotated = rotateMoveGroup(drag.moveSnapshot, delta, frameW, frameH);
    commitUpdates(
      rotated.map((m) => ({ trackId: m.trackId, patch: { points: m.points } })),
      record,
    );
  };

  const applyCornerDrag = (drag: DragState, rawX: number, rawY: number, record: boolean) => {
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

  const applyMarqueeDrag = (
    drag: DragState,
    e: PointerEvent<SVGSVGElement>,
    rawX: number,
    rawY: number,
    record: boolean,
  ) => {
    if (!drag.startNorm || record) return;
    if (checkThreshold(drag, e.clientX, e.clientY)) {
      setMarquee(buildMarqueeRect(drag.startNorm, rawX, rawY));
    }
  };

  const applyDrag = (e: PointerEvent<SVGSVGElement>, record: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const [rawX, rawY] = pointerToNorm(e.clientX, e.clientY);
    switch (drag.kind) {
      case "marquee":
        applyMarqueeDrag(drag, e, rawX, rawY, record);
        return;
      case "move":
        if (checkThreshold(drag, e.clientX, e.clientY)) {
          applyMoveDrag(drag, rawX, rawY, e.altKey, record);
        }
        return;
      case "resize":
        applyResizeDrag(drag, rawX, rawY, e.shiftKey, record);
        return;
      case "rotate":
        applyRotateDrag(drag, rawX, rawY, e.shiftKey, record);
        return;
      case "path":
        if (checkThreshold(drag, e.clientX, e.clientY)) {
          applyPathDrag(drag, rawX, rawY, e.altKey, record);
        }
        return;
      case "corner":
        applyCornerDrag(drag, rawX, rawY, record);
        return;
    }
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

    const track = tracks.find((t) => t.id === trackId);
    const pt = kind === "path" ? track?.points?.[index] : undefined;

    svgRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      trackId,
      kind,
      index,
      startClient: [e.clientX, e.clientY],
      startPt: pt ? [pt[0], pt[1]] : undefined,
      moved: kind !== "path",
    };
    if (kind !== "path") onDragStateChange?.(true);
  };

  const startMoveTracks = (
    e: PointerEvent<SVGElement>,
    trackIds: readonly string[],
    clickAction?: { kind: "focus" | "toggle"; trackId: string },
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
      kind: "move",
      index: -1,
      startNorm: pointerToNorm(e.clientX, e.clientY),
      startClient: [e.clientX, e.clientY],
      moved: false,
      clickAction,
      moveSnapshot,
    };
  };

  const handleUnselectedTrackPointerDown = (e: PointerEvent<SVGElement>, trackId: string) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (selectedVertex) onSelectVertex(null);
    const multi = e.metaKey || e.ctrlKey || e.shiftKey;
    onSelectTrack(trackId, multi);
    if (!multi) startMoveTracks(e, [trackId]);
  };

  const handleGroupTrackPointerDown = (
    e: PointerEvent<SVGElement>,
    trackId: string,
    groupIds: readonly string[],
  ) => {
    if (e.button !== 0) return;
    const isMod = e.metaKey || e.ctrlKey || e.shiftKey;
    startMoveTracks(e, groupIds, { kind: isMod ? "toggle" : "focus", trackId });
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

  const startRotateTracks = (e: PointerEvent<SVGElement>, trackIds: readonly string[]) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (selectedVertex) onSelectVertex(null);
    const moveSnapshot = buildMoveGroupSnapshot(tracks, trackIds, frameW, frameH);
    if (!moveSnapshot) return;
    const [rawX, rawY] = pointerToNorm(e.clientX, e.clientY);
    const cx = ((moveSnapshot.bounds.minX + moveSnapshot.bounds.maxX) / 2) * frameW;
    const cy = ((moveSnapshot.bounds.minY + moveSnapshot.bounds.maxY) / 2) * frameH;
    svgRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      trackId: trackIds[0] ?? "",
      kind: "rotate",
      index: -1,
      startAngle: Math.atan2(rawY * frameH - cy, rawX * frameW - cx),
      moveSnapshot,
    };
    setRotateAngleDeg(0);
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
    const isSharp = !track.smooth || (pt[2] ?? 0) >= 0.99;
    const next: PathPoint[] = pts.map((p, i) => {
      if (i === idx) return isSharp ? [p[0], p[1]] : [p[0], p[1], 1];
      return track.smooth ? p : [p[0], p[1], 1];
    });
    onUpdateTrack(track.id, { smooth: true, points: next }, true);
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

  const startMarquee = (pointerId: number, clientX: number, clientY: number, additive: boolean) => {
    svgRef.current?.setPointerCapture(pointerId);
    dragRef.current = {
      pointerId,
      trackId: "",
      kind: "marquee",
      index: -1,
      startNorm: pointerToNorm(clientX, clientY),
      startClient: [clientX, clientY],
      moved: false,
      additive,
    };
  };

  const handleBackgroundPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 || appendPointAtPointer(e)) return;
    startMarquee(e.pointerId, e.clientX, e.clientY, e.metaKey || e.ctrlKey || e.shiftKey);
  };

  const startMarqueeRef = useRef(startMarquee);
  startMarqueeRef.current = startMarquee;

  // Allow starting marquee selection in the dark viewport margin outside the OBS frame
  useEffect(() => {
    const el = viewportRef?.current;
    if (!el) return;
    const onViewportDown = (e: globalThis.PointerEvent) => {
      if (e.target !== el || e.button !== 0) return;
      startMarqueeRef.current(
        e.pointerId,
        e.clientX,
        e.clientY,
        e.metaKey || e.ctrlKey || e.shiftKey,
      );
    };
    el.addEventListener("pointerdown", onViewportDown);
    return () => el.removeEventListener("pointerdown", onViewportDown);
  }, [viewportRef]);

  const finishMarquee = (drag: DragState, e: PointerEvent<SVGSVGElement>) => {
    setMarquee(null);
    if (drag.moved && drag.startNorm) {
      const [rawX, rawY] = pointerToNorm(e.clientX, e.clientY);
      const hitIds = findTracksInRect(
        tracks,
        buildMarqueeRect(drag.startNorm, rawX, rawY),
        frameW,
        frameH,
      );
      if (selectedVertex) onSelectVertex(null);
      if (hitIds.length > 0 || !drag.additive) onSelectTracks(hitIds, drag.additive);
      return;
    }
    if (selectedVertex) {
      onSelectVertex(null);
      return;
    }
    if (selectedTrackIds.length > 0) onClearSelection();
  };

  const endDrag = (e: PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;

    if (drag.kind === "marquee") {
      finishMarquee(drag, e);
      return;
    }
    if ((drag.kind === "move" || drag.kind === "path") && !drag.moved) {
      if (drag.clickAction) {
        onSelectTrack(drag.clickAction.trackId, drag.clickAction.kind === "toggle");
      }
      return;
    }

    // Re-attach briefly so applyDrag sees the drag record, then clear
    dragRef.current = drag;
    applyDrag(e, true);
    dragRef.current = null;
    setGuides({ x: null, y: null });
    setRotateAngleDeg(null);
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

      {showGroupBox ? (
        <GroupBoundsFrame tracks={selectedPathTracks} frameW={frameW} frameH={frameH} />
      ) : null}

      {unselectedPathTracks.length > 0 ? (
        <UnselectedPaths
          tracks={unselectedPathTracks}
          frameW={frameW}
          frameH={frameH}
          onPointerDownTrack={handleUnselectedTrackPointerDown}
        />
      ) : null}

      {showGroupBox ? (
        <GroupTransformBox
          tracks={selectedPathTracks}
          frameW={frameW}
          frameH={frameH}
          rotateAngleDeg={rotateAngleDeg}
          onPointerDownTrack={(e, trackId) =>
            handleGroupTrackPointerDown(e, trackId, groupTrackIds)
          }
          onStartResize={(e, handle) => startResizeTracks(e, groupTrackIds, handle)}
          onStartRotate={(e) => startRotateTracks(e, groupTrackIds)}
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
              rotateAngleDeg={rotateAngleDeg}
              onStartDrag={(e, idx) => startDrag(e, track.id, "path", idx)}
              onStartMoveTrack={(e) => startMoveTracks(e, [track.id])}
              onStartResizeTrack={(e, handle) => startResizeTracks(e, [track.id], handle)}
              onStartRotateTrack={(e) => startRotateTracks(e, [track.id])}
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

      {marquee ? (
        <rect
          x={marquee.minX * frameW}
          y={marquee.minY * frameH}
          width={Math.max(1, (marquee.maxX - marquee.minX) * frameW)}
          height={Math.max(1, (marquee.maxY - marquee.minY) * frameH)}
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
