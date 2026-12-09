import { type ReactNode, useEffect, useRef, useState } from "react";
import styles from "./popover.module.css";

export interface PopoverProps {
  trigger: ReactNode;
  align?: "left" | "right";
  children: (close: () => void) => ReactNode;
}

export function Popover({ trigger, align = "right", children }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className={styles.wrap}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((prev) => !prev)}>
        {trigger}
      </button>
      {open ? (
        <div className={`${styles.menu} ${align === "left" ? styles.left : ""}`}>
          {children(() => setOpen(false))}
        </div>
      ) : null}
    </div>
  );
}

export { styles as popoverStyles };
