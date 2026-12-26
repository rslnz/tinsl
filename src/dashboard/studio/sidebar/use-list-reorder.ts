import { defaultPreset, Feedback, PointerActivationConstraints } from "@dnd-kit/dom";
import { type DragDropEventHandlers, KeyboardSensor, PointerSensor } from "@dnd-kit/react";
import { isSortable } from "@dnd-kit/react/sortable";
import { type RefObject, useLayoutEffect, useReducer, useRef, useState } from "react";
import { cancelOnEdit, useSortableItem } from "../../ui/sortable-item.js";

type Drop = { group: string; index: number; edge: "before" | "after" };
export interface LayerOrder {
  id: string;
  group: string;
  index: number;
  count: number;
  move: (index: number) => void;
  drop?: Drop["edge"];
}

type Events = DragDropEventHandlers<RefObject<LayerOrder>>;
type Operation = Parameters<Events["onDragEnd"]>[0]["operation"];

const plugins = defaultPreset.plugins.map((plugin) =>
  plugin === Feedback
    ? Feedback.configure({
        feedback: (_, manager) =>
          manager.dragOperation.activatorEvent instanceof KeyboardEvent ? "default" : "clone",
        // A null animation skips dnd-kit’s keyboard focus restoration.
        dropAnimation: { duration: 0 },
      })
    : plugin,
);

const sensors = [
  KeyboardSensor,
  PointerSensor.configure({
    activationConstraints: ({ pointerType }) => [
      pointerType === "touch"
        ? new PointerActivationConstraints.Delay({ value: 250, tolerance: 5 })
        : new PointerActivationConstraints.Distance({ value: 5 }),
    ],
    preventActivation({ target }, source) {
      if (!(target instanceof Element) || target.closest("li") !== source.element) return true;
      return !target.closest("[data-layer-grip]");
    },
  }),
];

export function useLayerDrag(order: LayerOrder, renaming = false) {
  const { id, index, group, count, drop } = order;
  const enabled = count > 1 && !renaming;

  // Keep the current project callback without re-registering the layer on every edit.
  const data = useRef(order);
  useLayoutEffect(() => {
    data.current = order;
  });
  const drag = useSortableItem({ id, index, group, data, enabled });

  return { ...drag, "data-drop": drop };
}

function dropEdge(from: number, index: number, element: Element, y: number): Drop["edge"] {
  if (index === from + 1) return "after";
  if (index === from - 1) return "before";
  const { top, height } = element.getBoundingClientRect();
  return y >= top + height / 2 ? "after" : "before";
}

function pointerDrop(
  { source, target, position }: Operation,
  point = position.current,
  candidates: Iterable<NonNullable<Operation["target"]>> = target ? [target] : [],
): Drop | undefined {
  if (!source) return;
  const { group, index: from, count } = source.data.current;
  const { x, y } = point;
  const hit = document.elementFromPoint(x, y);
  const list = source.element?.parentElement;
  // The blank area below the last root entry is also a drop target.
  if (group === "top" && list && hit === list && from !== count - 1) {
    const last = list.lastElementChild?.getBoundingClientRect();
    if (last && y >= last.bottom) return { group, index: count - 1, edge: "after" };
  }

  for (const row of candidates) {
    if (row.id === source.id || !row.element?.contains(hit)) continue;
    const { index, group: targetGroup } = row.data.current;
    if (targetGroup !== group) continue;
    return { group, index, edge: dropEdge(from, index, row.element, y) };
  }
}

function commitDrop(
  { operation, canceled, nativeEvent }: Parameters<Events["onDragEnd"]>[0],
  manager: Parameters<Events["onDragEnd"]>[1],
) {
  const { source, activatorEvent } = operation;
  if (canceled || !source) return;
  if (activatorEvent instanceof KeyboardEvent) {
    if (isSortable(source)) source.data.current.move(source.index);
    return;
  }

  const point =
    nativeEvent instanceof PointerEvent
      ? { x: nativeEvent.clientX, y: nativeEvent.clientY }
      : undefined;
  // The last pointer move can still be queued when the button is released.
  const next = pointerDrop(operation, point, manager.registry.droppables);
  if (next)
    source.data.current.move(
      next.index + Number(next.edge === "after") - Number(source.data.current.index < next.index),
    );
}

export function useListReorder() {
  const [drop, setDrop] = useState<Drop>();
  const [revision, resetPreview] = useReducer((value: number) => value + 1, 0);

  function show(next?: Drop) {
    setDrop((prev) =>
      prev?.group === next?.group && prev?.index === next?.index && prev?.edge === next?.edge
        ? prev
        : next,
    );
  }

  const events: Pick<Events, "onDragMove" | "onDragOver" | "onDragEnd"> = {
    onDragMove({ operation, to }) {
      if (to) show(pointerDrop(operation, to));
    },
    onDragOver(event) {
      if (event.operation.activatorEvent instanceof KeyboardEvent) return;
      // Pointer drops use insertion edges. Keep the rows stationary until release.
      event.preventDefault();
      show(pointerDrop(event.operation));
    },
    onDragEnd(event, manager) {
      setDrop(undefined);
      if (event.canceled && !event.nativeEvent) resetPreview();
      commitDrop(event, manager);
    },
  };

  function order(
    id: string,
    index: number,
    count: number,
    move: LayerOrder["move"],
    contour?: string,
  ): LayerOrder {
    const group = contour === undefined ? "top" : `shape:${contour}`;
    return {
      // A contour and its first decoration can share the same persisted id.
      id: contour === undefined ? `entry:${id}` : `layer:${id}`,
      group,
      index,
      count,
      move,
      drop: drop?.group === group && drop.index === index ? drop.edge : undefined,
    };
  }

  return { order, revision, provider: { sensors, plugins, onDragStart: cancelOnEdit, ...events } };
}
