import { useEffect, useRef, useState } from "react";
import styles from "./dashboard-page.module.css";
import { Button } from "./ui/button.js";

const RESTORE_NOTICE_MS = 8_000;

export function WidgetRemovedNotice({ name, onRestore }: { name: string; onRestore: () => void }) {
  const [visible, setVisible] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const remaining = useRef(RESTORE_NOTICE_MS);
  const paused = hovered || focused;

  useEffect(() => {
    if (!visible || paused) return;

    const start = performance.now();
    const timer = window.setTimeout(() => setVisible(false), remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (performance.now() - start));
    };
  }, [visible, paused]);

  if (!visible) return null;

  return (
    <div
      className={styles.deletedWidget}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
    >
      <p role="status">Deleted “{name}”</p>
      <Button onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onClick={onRestore}>
        Restore
      </Button>
    </div>
  );
}
