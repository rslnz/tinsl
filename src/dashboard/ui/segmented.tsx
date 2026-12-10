import type { ReactNode } from "react";
import { Button } from "./button.js";
import styles from "./segmented.module.css";

export interface SegmentedOption<T extends string> {
  value: T;
  label?: string;
  title?: string;
  icon?: ReactNode;
}

export interface SegmentedProps<T extends string> {
  value: T;
  options: readonly SegmentedOption<T>[];
  columns?: number;
  label?: string;
  onChange: (value: T) => void;
}

export function Segmented<T extends string>({
  value,
  options,
  columns,
  label,
  onChange,
}: SegmentedProps<T>) {
  const cols = columns ?? options.length;
  return (
    <fieldset
      aria-label={label}
      className={styles.segmented}
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Button
            key={opt.value}
            title={opt.title ?? opt.label}
            aria-pressed={active}
            aria-label={opt.label ?? opt.title ?? opt.value}
            className={styles.btn}
            variant={active ? "selected" : "neutral"}
            onClick={() => onChange(opt.value)}
          >
            {opt.icon}
            {opt.label ? <span>{opt.label}</span> : null}
          </Button>
        );
      })}
    </fieldset>
  );
}
