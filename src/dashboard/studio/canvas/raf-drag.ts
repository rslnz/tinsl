import { type PointerEvent, useCallback, useLayoutEffect, useRef } from "react";
import { useEditDrag } from "../../ui/use-edit-drag.js";

export function useCapturedDrag<S extends { pointerId: number }>({
  onMove,
  onEnd,
  onCancel,
}: {
  onMove: (state: S, event: PointerEvent, schedule: (run: () => void) => void) => void;
  onEnd: (state: S, event: PointerEvent) => void;
  onCancel: (state: S) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const raf = useRef(0);
  const pending = useRef<(() => void) | null>(null);

  const cancelRaf = () => {
    if (raf.current) {
      window.cancelAnimationFrame(raf.current);
      raf.current = 0;
    }

    pending.current = null;
  };

  const edit = useEditDrag<S>((active) => {
    cancelRaf();
    onCancel(active);
  });
  const drag = edit.active;

  function schedule(run: () => void) {
    const active = drag.current;
    pending.current = () => {
      if (drag.current === active) run();
    };

    if (raf.current) return;
    raf.current = window.requestAnimationFrame(() => {
      raf.current = 0;
      const fn = pending.current;
      pending.current = null;
      fn?.();
    });
  }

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
        cancelRaf();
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
  let moved = false;
  let raf = 0;
  let latest: globalThis.PointerEvent | null = null;
  let active = true;

  const flush = () => {
    raf = 0;
    if (active && latest) onMove(latest);
  };

  const cleanup = () => {
    if (!active) return;
    active = false;
    if (raf) window.cancelAnimationFrame(raf);
    raf = 0;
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

    if (!moved && Math.hypot(ev.clientX - startX, ev.clientY - startY) <= 3) return;
    moved = true;
    latest = ev;
    if (!raf) raf = window.requestAnimationFrame(flush);
  };

  const stop = (ev: globalThis.PointerEvent, apply: boolean) => {
    if (ev.pointerId !== pointerId) return;
    const didMove = moved;
    cleanup();
    if (apply && didMove) onCommit(ev);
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
