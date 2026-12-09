import type { ReactNode } from "react";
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
  onChange: (value: T) => void;
}

export function Segmented<T extends string>({
  value,
  options,
  columns,
  onChange,
}: SegmentedProps<T>) {
  const cols = columns ?? options.length;
  return (
    <div
      className={styles.segmented}
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            title={opt.title ?? opt.label}
            aria-pressed={active}
            className={`${styles.btn} ${active ? styles.active : ""}`}
            onClick={() => onChange(opt.value)}
          >
            {opt.icon}
            {opt.label ? <span>{opt.label}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
