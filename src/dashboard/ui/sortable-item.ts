import { Feedback } from "@dnd-kit/dom";
import { Sortable, type SortableTransition } from "@dnd-kit/dom/sortable";
import { type DragStartEvent, useDragDropManager } from "@dnd-kit/react";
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
        // dnd-kit retains the last drag source even after it leaves the registry.
        if (item.isDragSource) manager.actions.stop({ canceled: true });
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

// Roll back the DOM preview before another command can change the list or its history.
export function cancelOnEdit({ operation }: DragStartEvent) {
  const manager = operation.source?.manager;
  const signal = manager?.dragOperation.controller?.signal;
  if (!manager || !signal) return;
  const options = { capture: true, signal };
  const list = operation.source?.element?.closest("[data-sortable-list]");
  const feedback = manager.registry.plugins.get(Feedback);
  if (feedback) feedback.dropAnimation = undefined;
  const cancel = (event?: Event) => {
    // The default animation restores focus to the old row, closing a newly opened menu.
    if (feedback) feedback.dropAnimation = null;
    manager.actions.stop({ canceled: true, event });
  };

  document.addEventListener(
    "pointerdown",
    (event) => {
      if (!event.isPrimary) return;
      // Keep the clicked row mounted until its click is delivered.
      cancel(event.target instanceof Node && list?.contains(event.target) ? event : undefined);
    },
    options,
  );
  document.addEventListener(
    "keydown",
    (event) => {
      const history =
        (event.metaKey || event.ctrlKey) && ["z", "y"].includes(event.key.toLowerCase());
      if (history || event.key === "Delete" || event.key === "Backspace") cancel();
    },
    options,
  );
}
