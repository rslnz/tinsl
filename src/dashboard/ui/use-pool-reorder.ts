import { type PointerEvent, useEffect, useRef } from "react";
import { poolDragPreview } from "./pool-drag-preview.js";

interface Drag {
  id: number;
  source: number;
  x: number;
  y: number;
  moved: boolean;
  preview?: ReturnType<typeof poolDragPreview>;
}

function locate(list: HTMLUListElement, x: number, y: number) {
  const cells = Array.from(list.children) as HTMLElement[];

  for (let index = 0; index < cells.length; index++) {
    const cell = cells[index];
    if (!cell) continue;

    const rect = cell.getBoundingClientRect();
    if (y < rect.top || y > rect.bottom || x > rect.right) continue;
    if (x < list.getBoundingClientRect().left) return;

    const after = cell.dataset.move !== undefined && x > rect.left + rect.width / 2;

    return index + Number(after);
  }
}

export function usePoolReorder(enabled: boolean, move: (from: number, to: number) => void) {
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);

  useEffect(
    () => () => {
      drag.current?.preview?.clear();
    },
    [],
  );

  function start(event: PointerEvent<HTMLUListElement>) {
    if (drag.current && drag.current.id !== event.pointerId) return;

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
    };
  }

  function update(event: PointerEvent<HTMLUListElement>) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId || !event.buttons) return;
    if (!d.moved && Math.hypot(event.clientX - d.x, event.clientY - d.y) < 4) return;

    if (!d.moved) {
      d.preview = poolDragPreview(event.currentTarget, d.source, d.x, d.y);
      event.currentTarget.dataset.reordering = "";
      d.moved = true;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    const boundary = locate(event.currentTarget, event.clientX, event.clientY);
    const target = boundary === undefined ? d.source : boundary - Number(d.source < boundary);
    d.preview?.update(event.clientX, event.clientY, target);
  }

  function finish(event: PointerEvent<HTMLUListElement>) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;

    drag.current = null;
    d.preview?.clear();
    suppressClick.current = d.moved;

    const boundary =
      d.moved && event.type === "pointerup"
        ? locate(event.currentTarget, event.clientX, event.clientY)
        : undefined;

    if (boundary !== undefined) {
      const to = boundary - Number(d.source < boundary);

      if (to !== d.source) move(d.source, to);
    }
  }

  return {
    onPointerDown: start,
    onPointerMove: update,
    onPointerUp: finish,
    onPointerCancel: finish,
    onLostPointerCapture: finish,
    onClickCapture: (e: React.MouseEvent) => {
      if (suppressClick.current && e.detail) {
        e.stopPropagation();
        suppressClick.current = false;
      }
    },
    onDragStart: (e: React.DragEvent) => e.preventDefault(),
  };
}
