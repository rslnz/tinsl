import { useRef, useState } from "react";
import { parseDuration } from "./log-scale.js";
import styles from "./scrub-bar.module.css";
export function ScrubValue({
  label,
  value,
  display,
  min,
  max,
  disabled,
  durationScale,
  commit,
}: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  disabled: boolean;
  durationScale?: boolean;
  commit: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const finished = useRef(false);
  const button = useRef<HTMLButtonElement>(null);

  function finish(save: boolean) {
    if (draft === null || finished.current) return;
    finished.current = true;

    const number = durationScale ? parseDuration(draft) : Number(draft.trim().replace(",", "."));

    if (save && draft.trim() && Number.isFinite(number)) {
      commit(Math.min(max, Math.max(min, number)));
    }

    setDraft(null);
  }

  if (disabled) return <span className={styles.val}>{display}</span>;

  if (draft !== null) {
    return (
      <input
        ref={(input) => {
          if (input && input !== document.activeElement) {
            input.focus();
            input.select();
          }
        }}
        type="text"
        inputMode={durationScale ? "text" : "decimal"}
        aria-label={`Set ${label} value`}
        className={`${styles.val} ${styles.valueInput}`}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => finish(true)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key !== "Enter" && event.key !== "Escape") return;

          event.preventDefault();
          event.stopPropagation();
          finish(event.key === "Enter");
          requestAnimationFrame(() => button.current?.focus());
        }}
      />
    );
  }

  return (
    <button
      ref={button}
      type="button"
      className={`${styles.val} ${styles.valueButton}`}
      aria-label={`Edit ${label} value: ${display}`}
      onClick={() => {
        finished.current = false;
        setDraft(
          durationScale && value >= 60 && value % 60
            ? `${Math.floor(value / 60)}m ${value % 60}s`
            : durationScale
              ? display
              : String(value),
        );
      }}
    >
      {display}
    </button>
  );
}
