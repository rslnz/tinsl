import { type DragEvent, useState } from "react";

export interface DragHandlers {
  dragging: boolean;
  dropEdge?: "before" | "after";
  onDragStart: (e: DragEvent) => void;
  onDragOver: (e: DragEvent) => void;
  onDrop: (e: DragEvent) => void;
  onDragEnd: () => void;
}

type DragItem = { scope: string; id: string };
type DropTarget = DragItem & { edge: "before" | "after" };
type Move = (fromId: string, toIndex: number) => void;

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

function dropEdge(e: DragEvent, from: number, index?: number) {
  if (index !== undefined)
    return dropEdgeFor(from, index, e.clientY, e.currentTarget.getBoundingClientRect());

  const last = e.currentTarget.lastElementChild?.getBoundingClientRect();
  return last && e.clientY >= last.bottom ? "after" : undefined;
}

export function useListReorder() {
  const [drag, setDrag] = useState<DragItem | null>(null);
  const [drop, setDrop] = useState<DropTarget | null>(null);

  function clear() {
    setDrop(null);
    setDrag(null);
  }

  function target(scope: string, ids: string[], move: Move, index?: number) {
    function handle(e: DragEvent) {
      if (drag?.scope !== scope) {
        if (index === undefined) setDrop(null);
        return;
      }

      const from = ids.indexOf(drag.id);
      const over = index ?? ids.length - 1;
      const id = ids[over];
      const edge = dropEdge(e, from, index);
      if (!id || from < 0 || from === over || !edge) return setDrop(null);

      e.preventDefault();
      e.stopPropagation();

      if (e.type === "drop") {
        clear();
        move(drag.id, targetDropIndex(from, over, edge));
        return;
      }

      e.dataTransfer.dropEffect = "move";
      setDrop((prev) =>
        prev?.scope === scope && prev.id === id && prev.edge === edge ? prev : { scope, id, edge },
      );
    }

    return { onDragOver: handle, onDrop: handle };
  }

  function makeDrag(
    scope: string,
    id: string,
    index: number,
    move: Move,
    ids: string[],
  ): DragHandlers {
    return {
      ...target(scope, ids, move, index),
      dragging: drag?.scope === scope && drag.id === id,
      dropEdge: drop?.scope === scope && drop.id === id ? drop.edge : undefined,
      onDragStart(e) {
        e.stopPropagation();
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("application/x-tinsl-layer", id);
        setDrag({ scope, id });
      },
      onDragEnd: clear,
    };
  }

  function makeEndDrop(scope: string, ids: string[], move: Move) {
    return {
      ...target(scope, ids, move),
      onDragLeave(e: DragEvent) {
        if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget))
          setDrop(null);
      },
    };
  }

  return { makeDrag, makeEndDrop };
}
