import { useLayoutEffect } from "react";
import s from "./sync-status.module.css";

export function SyncSpinner({ label = "Syncing with OBS" }: { label?: string }) {
  return <span className={s.spinner} role="status" aria-label={label} title={label} />;
}

function warn(event: BeforeUnloadEvent) {
  event.preventDefault();
  event.returnValue = true;
}

export function useSyncWarning(active: boolean, pending: { current: boolean }) {
  useLayoutEffect(() => {
    if (!active) return;

    pending.current = true;
    window.addEventListener("beforeunload", warn);

    return () => {
      pending.current = false;
      window.removeEventListener("beforeunload", warn);
    };
  }, [active, pending]);
}
