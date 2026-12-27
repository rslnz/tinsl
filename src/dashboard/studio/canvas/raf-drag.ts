import { type PointerEvent, useCallback, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useEditDrag } from "../../ui/use-edit-drag.js";

type Schedule = (run: () => void) => void;

interface DragPreview {
  geometry: Schedule;
  document: Schedule;
}

export interface ShapeDrag {
  pointerId: number;
  x: number;
  y: number;
  rect: DOMRect;
  moved: boolean;
}

export function trackMovement(drag: ShapeDrag, event: PointerEvent): void {
  drag.moved ||= Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 2;
}

function createDragPreview() {
  let frame: number | null = null;
  let pending: (() => void) | null = null;

  function paint() {
    frame = null;
    const run = pending;
    pending = null;
    run?.();
  }

  function enqueue(run: () => void) {
    pending = run;
    frame ??= window.requestAnimationFrame(paint);
  }

  return {
    // Local geometry must reach the canvas and its handles in the same paint.
    geometry: (run: () => void) => enqueue(() => flushSync(run)),
    document: enqueue,
    cancel() {
      if (frame !== null) window.cancelAnimationFrame(frame);
      frame = null;
      pending = null;
    },
  };
}

export function useCapturedDrag<S extends { pointerId: number }>({
  onMove,
  onEnd,
  onCancel,
}: {
  onMove: (state: S, event: PointerEvent, schedule: DragPreview) => void;
  onEnd: (state: S, event: PointerEvent) => void;
  onCancel: (state: S) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [schedule] = useState(createDragPreview);
  const edit = useEditDrag<S>((active) => {
    schedule.cancel();
    onCancel(active);
  });
  const drag = edit.active;

  function begin(event: PointerEvent, init: (rect: DOMRect) => S | null): boolean {
    const node = root.current;
    if (!node || drag.current || !event.isPrimary || event.button !== 0) return false;

    event.stopPropagation();
    const state = init(node.getBoundingClientRect());
    if (!state) return false;

    return edit.begin(event, state, node);
  }

  return {
    root,
    begin,
    events: {
      onPointerMove(event: PointerEvent) {
        const active = drag.current;
        if (active?.pointerId !== event.pointerId) return;

        event.stopPropagation();
        onMove(active, event, schedule);
      },
      onPointerUp(event: PointerEvent) {
        const active = edit.take(event);
        if (!active) return;

        event.stopPropagation();
        schedule.cancel();
        onEnd(active, event);
      },
      onPointerCancel: edit.cancel,
      onLostPointerCapture: edit.cancel,
    },
  };
}

export function startWindowDrag({
  pointerId,
  startX,
  startY,
  onMove,
  onCommit,
  onCleanup,
  onEnd,
}: {
  pointerId: number;
  startX: number;
  startY: number;
  onMove: (ev: globalThis.PointerEvent) => void;
  onCommit: (ev: globalThis.PointerEvent) => void;
  onCleanup: () => void;
  onEnd?: () => void;
}): () => void {
  const schedule = createDragPreview();
  let moved = false;
  let active = true;

  const hasMoved = (ev: globalThis.PointerEvent) =>
    moved || Math.hypot(ev.clientX - startX, ev.clientY - startY) > 3;

  const cleanup = () => {
    if (!active) return;

    active = false;
    schedule.cancel();

    window.removeEventListener("pointermove", handleMove);
    window.removeEventListener("pointerup", handleUp);
    window.removeEventListener("pointercancel", handleCancel);
    window.removeEventListener("blur", cleanup);

    onCleanup();
    onEnd?.();
  };

  const handleMove = (ev: globalThis.PointerEvent) => {
    if (ev.pointerId !== pointerId) return;
    if (ev.buttons === 0) {
      cleanup();
      return;
    }

    if (!hasMoved(ev)) return;

    moved = true;
    schedule.geometry(() => onMove(ev));
  };

  const stop = (ev: globalThis.PointerEvent, apply: boolean) => {
    if (ev.pointerId !== pointerId) return;

    const shouldCommit = apply && hasMoved(ev);
    cleanup();
    if (shouldCommit) onCommit(ev);
  };

  const handleUp = (ev: globalThis.PointerEvent) => stop(ev, true);
  const handleCancel = (ev: globalThis.PointerEvent) => stop(ev, false);

  window.addEventListener("pointermove", handleMove);
  window.addEventListener("pointerup", handleUp);
  window.addEventListener("pointercancel", handleCancel);
  window.addEventListener("blur", cleanup);

  return cleanup;
}

export type StartCanvasDrag = (start: (onEnd: () => void) => (() => void) | undefined) => void;

export function useWindowDrag(itemId: string | undefined, revision: number) {
  const drag = useRef<{ itemId?: string; revision: number; stop: () => void } | null>(null);
  const cancelCanvasDrag = useCallback(() => {
    const active = drag.current;
    if (!active) return false;
    drag.current = null;
    active.stop();
    return true;
  }, []);

  useLayoutEffect(() => {
    const active = drag.current;
    if (active && (active.itemId !== itemId || active.revision !== revision)) cancelCanvasDrag();
  }, [itemId, revision, cancelCanvasDrag]);
  useLayoutEffect(
    () => () => {
      cancelCanvasDrag();
    },
    [cancelCanvasDrag],
  );

  const startDrag: StartCanvasDrag = (start) => {
    cancelCanvasDrag();
    const stop = start(() => {
      if (drag.current?.stop === stop) drag.current = null;
    });
    if (stop) drag.current = { itemId, revision, stop };
  };

  return { startDrag, cancelCanvasDrag };
}
