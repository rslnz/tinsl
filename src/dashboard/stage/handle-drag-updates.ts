import type { PathPoint, Point2D } from "../../shared/index.js";
import type { DragState, DragSurface } from "./handle-drag.js";
import type { HandlesOverlayProps, TrackPatchEntry } from "./handles-overlay.js";
import {
  rotateMoveGroup,
  scaleMoveGroup,
  snapMoveDelta,
  snapPathPoint,
  translateMoveGroup,
} from "./stage-geometry.js";

type DragGuides = { x: number | null; y: number | null };
type TrackUpdates = Pick<HandlesOverlayProps, "onUpdateTrack" | "onBatchUpdateTracks">;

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

export function pathDragUpdates(
  { tracks, frameW, frameH, onUpdateTrack }: DragSurface & Pick<TrackUpdates, "onUpdateTrack">,
  setGuides: (guides: DragGuides) => void,
) {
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

  return { applyPathDrag, applyCornerDrag };
}

function trackCommit({ onUpdateTrack, onBatchUpdateTracks }: TrackUpdates) {
  return (updates: readonly TrackPatchEntry[], record: boolean) => {
    if (updates.length === 1 && updates[0]) {
      onUpdateTrack(updates[0].trackId, updates[0].patch, record);
    } else if (updates.length > 1) {
      onBatchUpdateTracks(updates, record);
    }
  };
}

export function groupMoveUpdates(
  { frameW, frameH, onUpdateTrack, onBatchUpdateTracks }: DragSurface & TrackUpdates,
  setGuides: (guides: DragGuides) => void,
) {
  const commitUpdates = trackCommit({ onUpdateTrack, onBatchUpdateTracks });

  return (drag: DragState, rawX: number, rawY: number, bypass: boolean, record: boolean) => {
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
}

export function groupTransformUpdates(
  { frameW, frameH, onUpdateTrack, onBatchUpdateTracks }: DragSurface & TrackUpdates,
  setRotateAngleDeg: (angle: number | null) => void,
) {
  const commitUpdates = trackCommit({ onUpdateTrack, onBatchUpdateTracks });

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

  return { applyResizeDrag, applyRotateDrag };
}
