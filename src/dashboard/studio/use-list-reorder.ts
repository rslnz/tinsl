import { type DragEvent, type MutableRefObject, useEffect, useRef, useState } from "react";

export interface DragHandlers {
  dragging: boolean;
  dropEdge?: "before" | "after";
  onDragStart: (e: DragEvent) => void;
  onDragOver: (e: DragEvent) => void;
  onDrop: (e: DragEvent) => void;
  onDragEnd: () => void;
}

type DragItem = { scope: string; id: string };
type DropTarget = { scope: string; id: string; edge: "before" | "after" };

interface ReorderState {
  drag: DragItem | null;
  drop: DropTarget | null;
  pending: MutableRefObject<(() => void) | null>;
  setDrag: (next: DragItem | null) => void;
  setDrop: (next: DropTarget | null | ((prev: DropTarget | null) => DropTarget | null)) => void;
  clearDrop: () => void;
  clear: () => void;
}

function dropEdgeFor(
  from: number,
  index: number,
  clientY: number,
  rect: DOMRect,
): "before" | "after" {
  if (index === from + 1) return "after";
  if (index === from - 1) return "before";

  return clientY < rect.top + rect.height / 2 ? "before" : "after";
}

function targetDropIndex(from: number, over: number, edge: "before" | "after") {
  if (edge === "before") return from < over ? over - 1 : over;
  return from < over ? over : over + 1;
}

function createDragHandlers(
  state: ReorderState,
  scope: string,
  id: string,
  index: number,
  onMove: (fromId: string, toIndex: number) => void,
  listIds: string[],
): DragHandlers {
  const { drag, drop, pending, setDrag, setDrop, clearDrop, clear } = state;

  return {
    dragging: drag?.scope === scope && drag.id === id,
    dropEdge: drop?.scope === scope && drop.id === id ? drop.edge : undefined,
    onDragStart(e) {
      e.stopPropagation();
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", id);
      pending.current = null;
      setDrag({ scope, id });
    },
    onDragOver(e) {
      if (!drag || drag.scope !== scope) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = "move";

      const from = listIds.indexOf(drag.id);
      if (drag.id === id || from < 0) return clearDrop();

      const edge = dropEdgeFor(from, index, e.clientY, e.currentTarget.getBoundingClientRect());
      const to = targetDropIndex(from, index, edge);
      if (to === from) return clearDrop();

      pending.current = () => onMove(drag.id, to);
      setDrop((prev) =>
        prev?.scope === scope && prev.id === id && prev.edge === edge ? prev : { scope, id, edge },
      );
    },
    onDrop(e) {
      if (!drag || drag.scope !== scope) return;
      e.preventDefault();
      e.stopPropagation();
      if (drag.id === id) {
        clear();
        return;
      }

      const commit = pending.current;
      clear();
      commit?.();
    },
    onDragEnd() {
      const commit = pending.current;
      clear();
      commit?.();
    },
  };
}

function createEndDrop(
  state: ReorderState,
  scope: string,
  listIds: string[],
  onMove: (fromId: string, toIndex: number) => void,
) {
  const { drag, pending, setDrop, clearDrop, clear } = state;
  const lastId = listIds.at(-1);

  return {
    onDragOver(e: DragEvent) {
      if (!drag || drag.scope !== scope || !lastId) return;
      const lastRect = e.currentTarget.lastElementChild?.getBoundingClientRect();
      if (!lastRect || e.clientY < lastRect.bottom) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (drag.id === lastId) return clearDrop();
      pending.current = () => onMove(drag.id, listIds.length - 1);
      setDrop((prev) =>
        prev?.scope === scope && prev.id === lastId && prev.edge === "after"
          ? prev
          : { scope, id: lastId, edge: "after" },
      );
    },
    onDrop(e: DragEvent) {
      if (!drag || drag.scope !== scope || !lastId || drag.id === lastId) return;
      e.preventDefault();
      const commit = pending.current;
      clear();
      commit?.();
    },
  };
}

export function useListReorder() {
  const [drag, setDrag] = useState<DragItem | null>(null);
  const [drop, setDrop] = useState<DropTarget | null>(null);
  const pending = useRef<(() => void) | null>(null);

  function clearDrop() {
    pending.current = null;
    setDrop(null);
  }

  function clear() {
    clearDrop();
    setDrag(null);
  }

  useEffect(() => {
    if (!drag) return;

    const allow = (e: globalThis.DragEvent) => {
      if (!pending.current) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    };

    const commit = (e: globalThis.DragEvent) => {
      if (!pending.current) return;
      e.preventDefault();
      const run = pending.current;
      pending.current = null;
      setDrag(null);
      setDrop(null);
      run();
    };

    window.addEventListener("dragover", allow);
    window.addEventListener("drop", commit);
    return () => {
      window.removeEventListener("dragover", allow);
      window.removeEventListener("drop", commit);
    };
  }, [drag]);

  const state: ReorderState = { drag, drop, pending, setDrag, setDrop, clearDrop, clear };

  return {
    makeDrag: (
      scope: string,
      id: string,
      index: number,
      onMove: (fromId: string, toIndex: number) => void,
      listIds: string[],
    ) => createDragHandlers(state, scope, id, index, onMove, listIds),
    makeEndDrop: (
      scope: string,
      listIds: string[],
      onMove: (fromId: string, toIndex: number) => void,
    ) => createEndDrop(state, scope, listIds, onMove),
  };
}
