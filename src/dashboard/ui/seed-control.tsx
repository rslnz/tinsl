import { useEffect, useState } from "react";
import { IconButton } from "./icon-button.js";
import { ICON_SIZE, IconChevronLeft, IconChevronRight, IconDice } from "./icons.js";
import styles from "./seed-control.module.css";
import { SharedButton } from "./shared-button.js";

export interface SeedControlProps {
  value: number;
  overridden?: boolean;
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

    if (next !== value) onCommit(next);
  };

  const commitDraft = () => {
    const next = draft.trim() ? clampSeed(draft, value) : value;
    setDraft(String(next));

    if (next !== value) onCommit(next);
  };

  return (
    <div className={styles.row}>
      <span className={styles.seedLabel} data-custom={overridden}>
        Seed
        {overridden && onResetOverride && <SharedButton label="seed" onClick={onResetOverride} />}
      </span>
      <div className={styles.stepper}>
        <IconButton
          title="Previous seed"
          quiet
          disabled={value <= MIN_SEED}
          onClick={() => step(-1)}
        >
          <IconChevronLeft size={ICON_SIZE.xs} />
        </IconButton>

        <input
          type="text"
          inputMode="numeric"
          aria-label="Seed"
          name="seed"
          autoComplete="off"
          className={styles.input}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setDraft(String(value));
              e.currentTarget.select();
              return;
            }

            if (e.key === "Enter") e.currentTarget.blur();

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

        <IconButton title="Next seed" quiet disabled={value >= MAX_SEED} onClick={() => step(1)}>
          <IconChevronRight size={ICON_SIZE.xs} />
        </IconButton>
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
    </div>
  );
}
