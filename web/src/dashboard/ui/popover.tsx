import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Button } from "./button.js";
import styles from "./popover.module.css";

export interface PopoverProps {
  trigger: ReactNode;
  triggerClassName?: string;
  triggerIcon?: boolean;
  triggerQuiet?: boolean;
  triggerLabel?: string;
  align?: "left" | "right";
  children: (close: () => void) => ReactNode;
}

const VIEWPORT_MARGIN = 8;
const MENU_GAP = 4;

export function Popover({
  trigger,
  triggerClassName,
  triggerIcon,
  triggerQuiet,
  triggerLabel,
  align = "right",
  children,
}: PopoverProps) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({ visibility: "hidden" });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const btn = triggerRef.current;
      const menu = menuRef.current;
      if (!btn || !menu) return;

      const rect = btn.getBoundingClientRect();
      const menuW = menu.offsetWidth || 168;
      const menuH = menu.offsetHeight || 160;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      let left = align === "left" ? rect.left : rect.right - menuW;
      left = Math.max(VIEWPORT_MARGIN, Math.min(vw - menuW - VIEWPORT_MARGIN, left));

      const spaceBelow = vh - rect.bottom - MENU_GAP - VIEWPORT_MARGIN;
      const top =
        spaceBelow >= menuH || rect.top < menuH
          ? Math.min(vh - menuH - VIEWPORT_MARGIN, rect.bottom + MENU_GAP)
          : Math.max(VIEWPORT_MARGIN, rect.top - menuH - MENU_GAP);

      setMenuStyle({ top, left, visibility: "visible" });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, align]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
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
    <div className={styles.wrap}>
      <Button
        ref={triggerRef}
        iconOnly={triggerIcon}
        quiet={triggerQuiet}
        className={triggerClassName}
        title={triggerLabel}
        aria-label={triggerLabel}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
      >
        {trigger}
      </Button>
      {open
        ? createPortal(
            <div ref={menuRef} className={styles.menu} style={menuStyle}>
              {children(() => setOpen(false))}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

export { styles as popoverStyles };
