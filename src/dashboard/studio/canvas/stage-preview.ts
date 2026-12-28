import type { PointerEvent } from "react";
import { clampDelta } from "../../../shared/geometry/contain.js";
import { cutoutFrame } from "../../../shared/geometry/cutouts.js";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { movePath } from "../../../shared/geometry/path-edit.js";
import { insidePolygon } from "../../../shared/geometry/picking.js";
import { shapeExtent } from "../../../shared/geometry/transform-path.js";
import type { Point2D } from "../../../shared/index.js";
import {
  changePlacement,
  closedPath,
  type Placement,
  pathOf,
} from "../../../shared/scene/scene.js";
import { applyCutoutDelta, type CutoutFocus, cutoutShape } from "../cutout-editor.js";
import { dragLimits, type ShapeEditor } from "../shape-editor.js";
import { clientToCanvas, deltaToCanvas, innerRect } from "./coords.js";
import type { PathPreview } from "./path-editor.js";
import { changeVertices } from "./path-history.js";
import { startWindowDrag } from "./raf-drag.js";

export function stagePoint(e: React.MouseEvent<HTMLElement>, size: Video): Point2D {
  const [x, y] = clientToCanvas(e.clientX, e.clientY, innerRect(e.currentTarget), size);
  return [
    e.currentTarget.dataset.line === "Left" ? 0 : x,
    e.currentTarget.dataset.line === "Top" ? 0 : y,
  ];
}

export function previewStageItems(
  items: Placement[],
  selected: Placement | undefined,
  cutout: CutoutFocus | null,
  canvasSize: Video,
  draft?: PathPreview,
) {
  if (!draft || !selected) return items;

  const { editingVertices, ...delta } = draft;
  if (!cutout?.editing) {
    // The Points tool also exposes whole-shape transforms. Only vertex edits pin the cutouts.
    return editingVertices
      ? changeVertices(items, selected, delta, canvasSize)
      : changePlacement(items, selected, delta);
  }

  const cut = selected.cutouts?.find((c) => c.id === cutout.id);
  if (!cut) return items;

  const frame = cutoutFrame(selected, canvasSize);
  const shape = cutoutShape(canvasSize, selected, frame.toWorld(cut));
  const next = applyCutoutDelta(frame, shape, cut, delta);
  if (!next) return items;

  return items.map((item) =>
    item.id !== selected.id
      ? item
      : {
          ...item,
          cutouts: item.cutouts?.map((c) => (c.id === next.id ? next : c)),
        },
  );
}

export function createMoveTransform(
  item: Placement,
  points: Point2D[],
  contain: boolean,
  grip: "move" | number = "move",
) {
  const extent = shapeExtent(points, item.curves, closedPath(item));
  const target = grip === "move" ? null : grip;

  return (dx: number, dy: number) => ({
    points: movePath(extent, target, Math.round(dx), Math.round(dy), contain).slice(
      0,
      points.length,
    ),
    curves: item.curves,
  });
}

function createParentMove(
  item: Placement,
  points: Point2D[],
  editor: ShapeEditor,
  rect: DOMRect,
  startX: number,
  startY: number,
) {
  const { contain, limits, fitsInitial } = dragLimits(editor);
  const moveAt = createMoveTransform(item, points, contain);

  return (ev: globalThis.PointerEvent) => {
    const [dx, dy] = deltaToCanvas(ev.clientX - startX, ev.clientY - startY, rect);
    return limits && fitsInitial ? clampDelta(dx, dy, false, moveAt, limits.fits) : moveAt(dx, dy);
  };
}

export function startParentDrag(
  e: PointerEvent<HTMLDivElement>,
  editor: ShapeEditor,
  showPath: (draft?: PathPreview) => void,
  onEnd?: () => void,
): (() => void) | undefined {
  const item = editor.item;
  if (!item || item.pointShape) return;

  const points = item.points ?? pathOf(item);
  if (points.length < 3) return;

  const pos = stagePoint(e, editor.canvasSize);
  if (!insidePolygon(pos, pathOf(item))) return;

  const rect = innerRect(e.currentTarget);
  if (rect.width <= 0 || rect.height <= 0) return;

  const closed = closedPath(item);
  const nextPatch = createParentMove(item, points, editor, rect, e.clientX, e.clientY);

  return startWindowDrag({
    pointerId: e.pointerId,
    startX: e.clientX,
    startY: e.clientY,
    onMove(ev) {
      showPath({ ...nextPatch(ev), closed });
    },
    onCommit(ev) {
      editor.patch(nextPatch(ev), true);
    },
    onCleanup() {
      showPath();
    },
    onEnd,
  });
}
