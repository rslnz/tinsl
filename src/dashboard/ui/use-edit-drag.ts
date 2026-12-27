import {
  createContext,
  type PointerEvent,
  useContext,
  useEffectEvent,
  useLayoutEffect,
  useRef,
} from "react";

interface EditHistory {
  revision: number;
  previewing: boolean;
  discardPreview: () => void;
}

export const EditContext = createContext<EditHistory | null>(null);

function listenForCancel(cancel: () => void) {
  const events = new AbortController();
  const options = { capture: true, signal: events.signal };

  window.addEventListener("blur", cancel, { signal: events.signal });
  window.addEventListener(
    "keydown",
    (key) => {
      if (key.key !== "Escape" || key.isComposing) return;

      key.preventDefault();
      key.stopPropagation();
      cancel();
    },
    options,
  );

  return events;
}

export function useEditDrag<T>(reset?: (state: T) => void) {
  const history = useContext(EditContext);
  const revision = history?.revision;

  const active = useRef<T | null>(null);
  const capture = useRef<{
    id: number;
    node: Element;
    events: AbortController;
    revision?: number;
  } | null>(null);

  function take(event?: PointerEvent): T | null {
    const held = capture.current;
    if (!held || (event && held.id !== event.pointerId)) return null;

    const state = active.current;
    active.current = null;
    capture.current = null;

    held.events.abort();
    if (held.node.hasPointerCapture(held.id)) held.node.releasePointerCapture(held.id);

    return state;
  }

  function cancel(event?: PointerEvent) {
    const state = take(event);
    if (!state) return;

    reset?.(state);
    history?.discardPreview();
  }

  // Undo may keep a field mounted. A late pointerup must never replay its edit.
  const stop = useEffectEvent(() => cancel());
  useLayoutEffect(() => {
    if (capture.current && capture.current.revision !== revision) stop();
  }, [revision]);
  useLayoutEffect(() => stop, []);

  function begin(event: PointerEvent, state: T, node: Element = event.currentTarget): boolean {
    if (active.current || !event.isPrimary || event.button !== 0) return false;

    const id = event.pointerId;
    node.setPointerCapture(id);
    const events = listenForCancel(() => cancel());
    capture.current = { id, node, events, revision };
    active.current = state;

    return true;
  }

  return { active, begin, take, cancel, discard: history?.discardPreview };
}
