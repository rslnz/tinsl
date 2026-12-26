import { createContext, useContext, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { positionHint } from "./floating.js";
import { IconReset } from "./icons.js";
import styles from "./section-header.module.css";

export const ResetScope = createContext<"path" | "frame" | "inset">("path");

const PATH_RESET_LABEL = "Use path settings";

export function SharedButton({ label, onClick }: { label: string; onClick: () => void }) {
  const scope = useContext(ResetScope);

  const hint =
    scope === "inset"
      ? "Use shared inset"
      : scope === "frame"
        ? "Use frame settings"
        : PATH_RESET_LABEL;

  const id = useId();

  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const tip = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    if (!anchor || !tip.current) return;
    return positionHint(anchor, tip.current, "shared", () => setAnchor(null));
  }, [anchor]);

  return (
    <span data-path-reset="" className={styles.customTag}>
      <button
        type="button"
        className={styles.sharedButton}
        aria-label={scope === "inset" ? `Reset ${label} inset` : `Use ${scope} ${label}`}
        aria-describedby={anchor ? id : undefined}
        onMouseEnter={(event) => setAnchor(event.currentTarget)}
        onFocus={(event) => setAnchor(event.currentTarget)}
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
        <IconReset size={11} />
      </button>
      {anchor &&
        createPortal(
          <span className={styles.tipArea} ref={tip}>
            <span id={id} role="tooltip" className={styles.customTip}>
              {hint}
            </span>
          </span>,
          anchor.closest("dialog") ?? document.body,
        )}
    </span>
  );
}
