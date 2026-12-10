import { useEffect, useState } from "react";
import { IconButton } from "./icon-button.js";
import { ICON_SIZE, IconChevronLeft, IconChevronRight, IconDice, IconReset } from "./icons.js";
import styles from "./seed-control.module.css";

export interface SeedControlProps {
  value: number;
  overridden?: boolean;
  onChange: (value: number) => void;
  onCommit: (value: number) => void;
  onResetOverride?: () => void;
}

const MIN_SEED = 0;
const MAX_SEED = 99999;

function clampSeed(raw: string, fallback: number): number {
  const n = Math.round(Number(raw));
  return Number.isFinite(n) ? Math.max(MIN_SEED, Math.min(MAX_SEED, n)) : fallback;
}

export function SeedControl({
  value,
  overridden = false,
  onChange,
  onCommit,
  onResetOverride,
}: SeedControlProps) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const step = (delta: number) => {
    const next = Math.max(MIN_SEED, Math.min(MAX_SEED, value + delta));
    setDraft(String(next));
    onCommit(next);
  };

  const commitDraft = () => {
    const next = clampSeed(draft, value);
    setDraft(String(next));
    onCommit(next);
  };

  return (
    <div className={styles.row}>
      <div className={styles.stepper}>
        <button
          type="button"
          className={styles.stepBtn}
          title="Previous seed"
          aria-label="Previous seed"
          disabled={value <= MIN_SEED}
          onClick={() => step(-1)}
        >
          <IconChevronLeft size={ICON_SIZE.xs} />
        </button>
        <input
          type="text"
          inputMode="numeric"
          aria-label="Seed"
          className={styles.input}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            if (/^\d+$/.test(e.target.value)) {
              onChange(clampSeed(e.target.value, value));
            }
          }}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.code === "Enter") commitDraft();
            if (e.code === "ArrowUp") {
              e.preventDefault();
              step(1);
            }

            if (e.code === "ArrowDown") {
              e.preventDefault();
              step(-1);
            }
          }}
        />
        <button
          type="button"
          className={styles.stepBtn}
          title="Next seed"
          aria-label="Next seed"
          disabled={value >= MAX_SEED}
          onClick={() => step(1)}
        >
          <IconChevronRight size={ICON_SIZE.xs} />
        </button>
      </div>

      <IconButton
        title="Randomize seed"
        onClick={() => {
          const next = 1 + Math.floor(Math.random() * 999);
          setDraft(String(next));
          onCommit(next);
        }}
      >
        <IconDice size={ICON_SIZE.sm} />
      </IconButton>
      {overridden && onResetOverride ? (
        <IconButton title="Reset side override" onClick={onResetOverride}>
          <IconReset size={ICON_SIZE.xs} />
        </IconButton>
      ) : null}
    </div>
  );
}
