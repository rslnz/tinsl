import type { PointerEvent } from "react";
import type { DecorTrack, PathPoint } from "../../shared/index.js";
import type { DragPointer, DragSurface } from "./handle-drag.js";
import type { HandlesOverlayProps } from "./handles-overlay.js";
import {
  buildMoveGroupSnapshot,
  type ResizeHandle,
  type SelectedVertex,
  snapPathPoint,
} from "./stage-geometry.js";

type Selection = Pick<
  HandlesOverlayProps,
  "selectedTrackIds" | "selectedVertex" | "onSelectVertex" | "onDragStateChange"
>;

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

export function vertexDragStart(
  {
    tracks,
    selectedTrackIds,
    onSelectTrack,
    onSelectVertex,
    onDragStateChange,
  }: DragSurface &
    Pick<Selection, "selectedTrackIds" | "onSelectVertex" | "onDragStateChange"> &
    Pick<HandlesOverlayProps, "onSelectTrack">,
  { svgRef, dragRef }: DragPointer,
) {
  return (e: PointerEvent<SVGElement>, trackId: string, kind: "path" | "corner", index: number) => {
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
}

export function trackDragStarts(
  {
    tracks,
    frameW,
    frameH,
    selectedVertex,
    onSelectTrack,
    onSelectVertex,
  }: DragSurface &
    Pick<Selection, "selectedVertex" | "onSelectVertex"> &
    Pick<HandlesOverlayProps, "onSelectTrack">,
  { svgRef, dragRef, pointerToNorm }: DragPointer,
) {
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

  return {
    startMoveTracks,
    handleGroupTrackPointerDown,
    handleUnselectedTrackPointerDown,
  };
}

export function groupTransformStarts(
  {
    tracks,
    frameW,
    frameH,
    selectedVertex,
    onSelectVertex,
    onDragStateChange,
  }: DragSurface & Pick<Selection, "selectedVertex" | "onSelectVertex" | "onDragStateChange">,
  { svgRef, dragRef, pointerToNorm }: DragPointer,
  setRotateAngleDeg: (angle: number | null) => void,
) {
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

  return { startResizeTracks, startRotateTracks };
}

export function pathPointEdits(
  {
    tracks,
    frameW,
    frameH,
    selectedTrackIds,
    selectedVertex,
    onUpdateTrack,
    onSelectVertex,
    onDragStateChange,
  }: DragSurface & Selection & Pick<HandlesOverlayProps, "onUpdateTrack">,
  { svgRef, dragRef, pointerToNorm }: DragPointer,
) {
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

  return { insertAndDragPoint, toggleSharpCorner, removePathPoint, appendPointAtPointer };
}
