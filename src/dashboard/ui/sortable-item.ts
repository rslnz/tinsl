import { Sortable, type SortableTransition } from "@dnd-kit/dom/sortable";
import { useDragDropManager } from "@dnd-kit/react";
import { type RefObject, useCallback, useLayoutEffect, useRef } from "react";

// dnd-kit leaves accessibility attributes on detached activators. An inactive row still
// contains working buttons and must not announce dragging or disable its descendants.
function clearDragAttributes(element: Element | null) {
  element?.removeAttribute("aria-describedby");
  element?.removeAttribute("aria-roledescription");
  element?.removeAttribute("aria-grabbed");
  element?.removeAttribute("aria-disabled");
}

interface Item {
  id: string;
  index: number;
  enabled: boolean;
  group?: string;
  data?: RefObject<unknown>;
  transition?: SortableTransition;
}

// The list uses drag events only. Register active rows without subscribing each one to drag state.
export function useSortableItem({ id, index, enabled, group, data, transition }: Item) {
  const manager = useDragDropManager();
  const slot = useRef<{ index: number; item?: Sortable }>({ index });

  // Re-registering each shifted row makes the accessibility plugin rescan the list for every row.
  useLayoutEffect(() => {
    slot.current.index = index;
    if (slot.current.item) slot.current.item.index = index;
  }, [index]);

  const ref = useCallback(
    (element: Element | null) => {
      if (!manager || !element) return;
      const input = {
        id,
        index: slot.current.index,
        group,
        element,
        data,
        transition,
        register: false,
      };
      const item = new Sortable({ ...input, type: group, accept: group }, manager);
      slot.current.item = item;
      const unregister = item.register();
      return () => {
        slot.current.item = undefined;
        unregister();
      };
    },
    [manager, id, group, data, transition],
  );

  return {
    ref: enabled ? ref : clearDragAttributes,
    role: "listitem",
    tabIndex: enabled ? 0 : undefined,
  };
}
