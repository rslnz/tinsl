import { createContext, useContext, useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { IconClose } from "./icons.js";
import styles from "./section-header.module.css";

export const ResetScope = createContext<"path" | "frame" | "inset">("path");

export const PATH_RESET_LABEL = "Use path settings";

export function SharedButton({ label, onClick }: { label: string; onClick: () => void }) {
  const scope = useContext(ResetScope);

  const hint =
    scope === "inset"
      ? "Use shared inset"
      : scope === "frame"
        ? "Use frame settings"
        : PATH_RESET_LABEL;

  const id = useId();

  const [anchor, setAnchor] = useState<DOMRect | null>(null);

  useEffect(() => {
    if (!anchor) return;

    const hide = () => setAnchor(null);

    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);

    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [anchor]);

  return (
    <span data-path-reset="" className={styles.customTag}>
      <button
        type="button"
        className={styles.sharedButton}
        aria-label={scope === "inset" ? `Reset ${label} inset` : `Use ${scope} ${label}`}
        aria-describedby={anchor ? id : undefined}
        onMouseEnter={(event) => setAnchor(event.currentTarget.getBoundingClientRect())}
        onFocus={(event) => setAnchor(event.currentTarget.getBoundingClientRect())}
        onMouseLeave={() => setAnchor(null)}
        onBlur={() => setAnchor(null)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setAnchor(null);
        }}
        onClick={(event) => {
          event.stopPropagation();
          onClick();
        }}
      >
        <IconClose size={12} />
      </button>
      {anchor &&
        createPortal(
          <span
            id={id}
            role="tooltip"
            className={styles.customTip}
            style={{
              left: Math.max(8, Math.min(anchor.left, window.innerWidth - 232)),
              top: anchor.top > 72 ? anchor.top - 6 : anchor.bottom + 6,
              transform: anchor.top > 72 ? "translateY(-100%)" : undefined,
            }}
          >
            {hint}
          </span>,
          document.body,
        )}
    </span>
  );
}
