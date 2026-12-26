import { type PointerEvent, useCallback, useEffect, useRef } from "react";
import { poolDragPreview } from "./pool-drag-preview.js";

interface CellRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
  movable: boolean;
}

interface Drag {
  id: number;
  source: number;
  x: number;
  y: number;
  moved: boolean;
  listLeft: number;
  cells: CellRect[];
  preview?: ReturnType<typeof poolDragPreview>;
}

function measureCells(list: HTMLUListElement): { listLeft: number; cells: CellRect[] } {
  const listLeft = list.getBoundingClientRect().left;
  const cells = Array.from(list.children, (child) => {
    const el = child as HTMLElement;
    const rect = el.getBoundingClientRect();
    return {
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
      movable: el.dataset.move !== undefined,
    };
  });
  return { listLeft, cells };
}

function locate(listLeft: number, cells: readonly CellRect[], x: number, y: number) {
  if (x < listLeft) return;
  let lastInRow = -1;
  for (let index = 0; index < cells.length; index++) {
    const rect = cells[index];
    if (!rect || y < rect.top || y > rect.bottom) continue;
    lastInRow = index;
    if (x > rect.right) continue;

    const after = rect.movable && x > rect.left + (rect.right - rect.left) / 2;
    return index + Number(after);
  }

  if (lastInRow >= 0) return lastInRow + Number(Boolean(cells[lastInRow]?.movable));
}

function activateDrag(d: Drag, list: HTMLUListElement, pointerId: number) {
  const measured = measureCells(list);
  d.listLeft = measured.listLeft;
  d.cells = measured.cells;
  d.preview = poolDragPreview(list, d.source, d.x, d.y);
  list.dataset.reordering = "";
  list.setPointerCapture(pointerId);
  d.moved = true;
}

export function reorderArray<T>(items: readonly T[], from: number, to: number): T[] {
  if (from === to) return [...items];
  const next = [...items];
  const [moved] = next.splice(from, 1);
  if (moved !== undefined) next.splice(to, 0, moved);
  return next;
}

function targetIndex(source: number, boundary: number): number {
  return boundary - Number(source < boundary);
}

export function usePoolReorder(enabled: boolean, move: (from: number, to: number) => void) {
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);

  const clearDrag = useCallback(() => {
    const active = drag.current;
    drag.current = null;
    active?.preview?.clear();
    return active;
  }, []);

  useEffect(() => () => void clearDrag(), [clearDrag]);

  function start(event: PointerEvent<HTMLUListElement>) {
    if ((drag.current && drag.current.id !== event.pointerId) || !event.isPrimary) return;
    suppressClick.current = false;
    if (!enabled || event.button !== 0 || !(event.target instanceof Element)) return;

    const cell = event.target.closest<HTMLElement>("li[data-move]");
    if (!cell || cell.parentElement !== event.currentTarget) return;

    drag.current = {
      id: event.pointerId,
      source: Number(cell.dataset.move),
      x: event.clientX,
      y: event.clientY,
      moved: false,
      listLeft: 0,
      cells: [],
    };
  }

  function update(event: PointerEvent<HTMLUListElement>) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    if (!event.buttons) {
      clearDrag();
      return;
    }

    if (!d.moved && Math.hypot(event.clientX - d.x, event.clientY - d.y) < 4) return;
    if (!d.moved) activateDrag(d, event.currentTarget, event.pointerId);

    const boundary = locate(d.listLeft, d.cells, event.clientX, event.clientY);
    const target = boundary === undefined ? d.source : targetIndex(d.source, boundary);
    d.preview?.update(event.clientX, event.clientY, target);
  }

  function finish(event: PointerEvent<HTMLUListElement>) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    clearDrag();
    suppressClick.current = d.moved;

    const boundary =
      d.moved && event.type === "pointerup"
        ? locate(d.listLeft, d.cells, event.clientX, event.clientY)
        : undefined;
    if (boundary === undefined) return;

    const to = targetIndex(d.source, boundary);
    if (to !== d.source) move(d.source, to);
  }

  return {
    onPointerDown: start,
    onPointerMove: update,
    onPointerUp: finish,
    onPointerCancel: finish,
    onLostPointerCapture: finish,
    onPointerLeave: () => {
      if (drag.current && !drag.current.moved) drag.current = null;
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (suppressClick.current && e.detail) {
        e.stopPropagation();
        suppressClick.current = false;
      }
    },
    onDragStart: (e: React.DragEvent) => e.preventDefault(),
  };
}
