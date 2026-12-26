import { type RefObject, useEffect, useEffectEvent } from "react";

export function restoreFocus(
  target: HTMLElement | null | undefined,
  host: Element | null | undefined,
): void {
  requestAnimationFrame(() => {
    if (document.activeElement === document.body || document.activeElement === host)
      target?.focus({ preventScroll: true });
  });
}

export function useOutsideDismiss(
  active: boolean,
  refs: readonly RefObject<Node | null>[],
  onOutside: () => void,
  options: {
    captureEscape?: boolean;
    focusin?: boolean;
    onEscape?: (event: KeyboardEvent) => void;
  } = {},
): void {
  const { captureEscape = false, focusin = false, onEscape } = options;
  const handleOutsideEvent = useEffectEvent((event: Event) => {
    const target = event.target;
    if (!(target instanceof Node)) return;
    if (refs.some((ref) => ref.current?.contains(target))) return;
    onOutside();
  });
  const handleEscape = useEffectEvent((event: KeyboardEvent) => {
    if (onEscape) onEscape(event);
    else onOutside();
  });

  useEffect(() => {
    if (!active) return;

    const onDown = (event: Event) => handleOutsideEvent(event);

    const onKey = (event: KeyboardEvent) => {
      if (event.isComposing || event.defaultPrevented || event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      handleEscape(event);
    };

    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey, captureEscape);
    if (focusin) window.addEventListener("focusin", onDown);

    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey, captureEscape);
      if (focusin) window.removeEventListener("focusin", onDown);
    };
  }, [active, captureEscape, focusin]);
}
