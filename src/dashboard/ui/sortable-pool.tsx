import { PointerActivationConstraints } from "@dnd-kit/dom";
import { DragDropProvider, KeyboardSensor, PointerSensor } from "@dnd-kit/react";
import { isSortable } from "@dnd-kit/react/sortable";
import { type ComponentPropsWithoutRef, type ReactNode, useId, useReducer, useRef } from "react";
import styles from "./color-editor.module.css";
import { type PoolGrid, poolDestination } from "./pool-position.js";
import { cancelOnEdit, useSortableItem } from "./sortable-item.js";

const transition = { duration: 100, easing: "ease-out" };
const sensors = [
  KeyboardSensor,
  PointerSensor.configure({
    activationConstraints: () => [new PointerActivationConstraints.Distance({ value: 4 })],
    preventActivation: () => false,
  }),
];

interface PoolListProps {
  label?: string;
  children: ReactNode;
  onMove: (from: number, to: number) => void;
}

function measurePool(list: HTMLElement): PoolGrid {
  // Capture insertion edges before dnd-kit starts moving the cells.
  return {
    left: list.getBoundingClientRect().left,
    count: list.querySelectorAll(":scope > li[data-move]").length,
    slots: Array.from(list.children, (cell) => cell.getBoundingClientRect()),
  };
}

export function PoolList({ children, label, onMove }: PoolListProps) {
  const grid = useRef<PoolGrid | null>(null);
  const [revision, resetPreview] = useReducer((value: number) => value + 1, 0);

  return (
    <DragDropProvider
      sensors={sensors}
      onDragStart={cancelOnEdit}
      onBeforeDragStart={({ operation: { source } }) => {
        const list = source?.element?.parentElement;
        grid.current = list ? measurePool(list) : null;
      }}
      onCollision={(event) => event.preventDefault()}
      onDragMove={({ operation: { source }, to }, manager) => {
        if (!grid.current || !to || !isSortable(source)) return;
        const index = poolDestination(grid.current, source.initialIndex, to.x, to.y);
        if (index === source.index) return;
        for (const target of manager.registry.droppables) {
          if (isSortable(target) && target.index === index) {
            void manager.actions.setDropTarget(target.id);
            break;
          }
        }
      }}
      onDragEnd={({ operation: { source }, nativeEvent, canceled }) => {
        const layout = grid.current;
        grid.current = null;
        if (canceled && !nativeEvent) resetPreview();
        if (canceled || !layout || !isSortable(source)) return;

        // Pointer moves are batched. Release can reach a different cell before the next frame.
        const from = source.initialIndex;
        const to =
          nativeEvent instanceof PointerEvent
            ? poolDestination(layout, from, nativeEvent.clientX, nativeEvent.clientY)
            : source.index;
        // Rebuild the preview if its optimistic DOM order diverged from the final drop.
        if (to !== source.index) resetPreview();
        if (from !== to) onMove(from, to);
      }}
    >
      <ul key={revision} data-sortable-list className={styles.swatches} aria-label={label}>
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
  const drag = useSortableItem({ id: useId(), index, enabled, transition });

  return (
    <li
      {...props}
      {...drag}
      data-move={enabled ? index : undefined}
      className={styles.swatchSlot}
    />
  );
}
