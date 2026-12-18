import { useLayoutEffect, useRef } from "react";
import { flushSync } from "react-dom";

const DOUBLE_CLICK_DELAY = 180;

export function useScrubClick(commit: (value: number) => void) {
  const latest = useRef(commit);
  const pending = useRef<() => void>(undefined);

  useLayoutEffect(() => {
    latest.current = commit;
  });

  useLayoutEffect(() => () => pending.current?.(), []);

  function cancelPendingClick() {
    pending.current?.();
    pending.current = undefined;
  }

  function deferClick(track: HTMLElement, value: number) {
    cancelPendingClick();
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    const apply = () => {
      cancelPendingClick();
      latest.current(value);
    };

    // A second click on this track may reset it. Other edits must see this value first.
    function beforeEdit(event: Event) {
      if (
        event.type === "pointerdown" &&
        event.target instanceof Node &&
        track.contains(event.target)
      )
        return;
      flushSync(apply);
    }

    window.addEventListener("pointerdown", beforeEdit, options);
    window.addEventListener("keydown", beforeEdit, options);
    const timer = window.setTimeout(apply, DOUBLE_CLICK_DELAY);
    pending.current = () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }

  return { deferClick, cancelPendingClick };
}
