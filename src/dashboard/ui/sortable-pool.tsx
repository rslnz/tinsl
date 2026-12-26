import { PointerActivationConstraints } from "@dnd-kit/dom";
import { DragDropProvider, KeyboardSensor, PointerSensor } from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import { type ComponentPropsWithoutRef, type ReactNode, useId, useRef } from "react";
import styles from "./color-editor.module.css";
import { sortableItem } from "./sortable-item.js";

const sensors = [
  KeyboardSensor,
  PointerSensor.configure({
    activationConstraints: () => [new PointerActivationConstraints.Distance({ value: 4 })],
    preventActivation: () => false,
  }),
];

interface Grid {
  left: number;
  slots: DOMRect[];
}

function destination(grid: Grid, from: number, x: number, y: number) {
  if (x < grid.left) return from;
  let boundary = -1;
  for (const [index, slot] of grid.slots.entries()) {
    if (y < slot.top || y > slot.bottom) continue;
    boundary = index + Number(x > slot.left + slot.width / 2);
    if (boundary === index) break;
  }

  return boundary < 0 ? from : boundary - Number(from < boundary);
}

interface PoolListProps {
  label?: string;
  children: ReactNode;
  onMove: (from: number, to: number) => void;
}

export function PoolList({ children, label, onMove }: PoolListProps) {
  const grid = useRef<Grid | null>(null);

  return (
    <DragDropProvider
      sensors={sensors}
      onBeforeDragStart={({ operation: { source } }) => {
        const list = source?.element?.parentElement;
        if (!list) return;
        // Measure fixed insertion boundaries before dnd-kit starts moving the cells.
        const cells = list.querySelectorAll(":scope > li[data-move]");
        grid.current = {
          left: list.getBoundingClientRect().left,
          slots: Array.from(cells, (cell) => cell.getBoundingClientRect()),
        };
      }}
      onCollision={(event) => event.preventDefault()}
      onDragMove={({ operation: { source }, to }, manager) => {
        if (!grid.current || !to || !isSortable(source)) return;
        const index = destination(grid.current, source.initialIndex, to.x, to.y);
        if (index === source.index) return;
        for (const target of manager.registry.droppables) {
          if (isSortable(target) && target.index === index) {
            void manager.actions.setDropTarget(target.id);
            break;
          }
        }
      }}
      onDragEnd={({ operation: { source }, canceled }) => {
        grid.current = null;
        if (!canceled && isSortable(source) && source.initialIndex !== source.index)
          onMove(source.initialIndex, source.index);
      }}
    >
      <ul className={styles.swatches} aria-label={label}>
        {children}
      </ul>
    </DragDropProvider>
  );
}

interface PoolSlotProps extends ComponentPropsWithoutRef<"li"> {
  index: number;
  enabled: boolean;
}

export function PoolSlot({ index, enabled, ...props }: PoolSlotProps) {
  const { ref } = useSortable({
    id: useId(),
    index,
    disabled: !enabled,
    transition: { duration: 100, easing: "ease-out" },
  });

  return (
    <li
      {...props}
      {...sortableItem(ref, enabled)}
      data-move={enabled ? index : undefined}
      className={styles.swatchSlot}
    />
  );
}
