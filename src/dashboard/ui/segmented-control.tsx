import { type KeyboardEvent, useRef } from "react";
import styles from "./segmented-control.module.css";

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  label: string;
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  role?: "group" | "tablist";
  className?: string;
}

function nextIndex(key: string, idx: number, count: number): number {
  if (key === "ArrowRight" || key === "ArrowDown") return (idx + 1) % count;
  if (key === "ArrowLeft" || key === "ArrowUp") return (idx - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return -1;
}

export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  role = "group",
  className,
}: SegmentedControlProps<T>) {
  const tabRef = useRef<HTMLDivElement>(null);
  const groupRef = useRef<HTMLFieldSetElement>(null);

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (!options.length) return;
    const idx = Math.max(
      0,
      options.findIndex((o) => o.value === value),
    );
    const step = nextIndex(event.key, idx, options.length);
    const target = options[step];
    if (!target) return;
    event.preventDefault();
    if (target.value !== value) onChange(target.value);
    const root = role === "tablist" ? tabRef.current : groupRef.current;
    root?.querySelectorAll<HTMLButtonElement>("button")[step]?.focus();
  }

  const groupClass = className ? `${styles.group} ${className}` : styles.group;
  const focusIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const isTab = role === "tablist";
  const buttons = options.map((option, index) => {
    const selected = option.value === value;
    const shared = {
      className: styles.option,
      tabIndex: index === focusIndex ? 0 : -1,
      onClick: () => !selected && onChange(option.value),
    };
    return isTab ? (
      <button key={option.value} type="button" role="tab" aria-selected={selected} {...shared}>
        {option.label}
      </button>
    ) : (
      <button key={option.value} type="button" aria-pressed={selected} {...shared}>
        {option.label}
      </button>
    );
  });

  return isTab ? (
    <div
      ref={tabRef}
      role="tablist"
      className={groupClass}
      aria-label={label}
      onKeyDown={onKeyDown}
    >
      {buttons}
    </div>
  ) : (
    <fieldset ref={groupRef} className={groupClass} aria-label={label} onKeyDown={onKeyDown}>
      {buttons}
    </fieldset>
  );
}
