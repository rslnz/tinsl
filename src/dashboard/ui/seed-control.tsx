import { useState } from "react";
import { AccordionCard } from "./accordion-card.js";
import { IconButton } from "./icon-button.js";
import { ICON_SIZE, IconChevronLeft, IconChevronRight, IconDice } from "./icons.js";
import styles from "./seed-control.module.css";

interface SeedControlProps {
  value: number;
  onCommit: (value: number) => void;
}

const MIN_SEED = 0;
const MAX_SEED = 99999;

function clampSeed(raw: string, fallback: number): number {
  const n = Math.round(Number(raw));
  return Number.isFinite(n) ? Math.max(MIN_SEED, Math.min(MAX_SEED, n)) : fallback;
}

function SeedControl({ value, onCommit }: SeedControlProps) {
  const [draft, setDraft] = useState<string | null>(null);

  const step = (delta: number) => {
    const next = Math.max(MIN_SEED, Math.min(MAX_SEED, value + delta));
    setDraft(null);
    if (next !== value) onCommit(next);
  };

  const commitDraft = () => {
    const raw = draft;
    setDraft(null);
    if (raw === null) return;
    const next = raw.trim() ? clampSeed(raw, value) : value;
    if (next !== value) onCommit(next);
  };

  return (
    <div className={styles.row}>
      <span className={styles.seedLabel}>Seed</span>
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
          value={draft ?? String(value)}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setDraft(null);
              e.currentTarget.select();
              return;
            }

            if (e.key === "Enter") {
              e.currentTarget.blur();
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              step(1);
            } else if (e.key === "ArrowDown") {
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
        quiet
        title="Randomize seed"
        onClick={() => {
          setDraft(null);
          onCommit(1 + Math.floor(Math.random() * 999));
        }}
      >
        <IconDice size={ICON_SIZE.sm} />
      </IconButton>
    </div>
  );
}

export function SeedCard({
  seed,
  preferenceKey,
  onCommit,
}: {
  seed?: number;
  preferenceKey?: string;
  onCommit: (seed: number) => void;
}) {
  return (
    <AccordionCard
      title="Advanced"
      preferenceKey={preferenceKey}
      defaultOpen={false}
      summary={seed ? `Seed ${seed}` : undefined}
    >
      <SeedControl value={seed ?? 0} onCommit={onCommit} />
    </AccordionCard>
  );
}
