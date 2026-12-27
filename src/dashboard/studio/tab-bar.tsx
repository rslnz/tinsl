import type { KeyboardEvent, ReactNode } from "react";
import s from "./tab-bar.module.css";

export interface TabEntry<T extends string> {
  id: T;
  label: ReactNode;
}

export function TabBar<T extends string>({
  tabs,
  active,
  label,
  className,
  onSelect,
  dataAttr,
}: {
  tabs: ReadonlyArray<TabEntry<T>>;
  active: T;
  label: string;
  className?: string;
  onSelect: (next: T) => void;
  dataAttr?: Record<string, string>;
}) {
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const key = e.key;
    if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "Home" && key !== "End") return;
    e.preventDefault();

    const idx = tabs.findIndex((entry) => entry.id === active);
    const nextIdx =
      key === "Home"
        ? 0
        : key === "End"
          ? tabs.length - 1
          : (idx + (key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    const next = tabs[nextIdx];
    if (!next) return;

    onSelect(next.id);
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIdx]?.focus();
  }

  return (
    <div
      className={className ? `${s.tabs} ${className}` : s.tabs}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      {...dataAttr}
    >
      {tabs.map((entry) => (
        <button
          key={entry.id}
          type="button"
          role="tab"
          tabIndex={active === entry.id ? 0 : -1}
          className={s.tab}
          aria-selected={active === entry.id}
          onClick={() => onSelect(entry.id)}
        >
          {entry.label}
        </button>
      ))}
    </div>
  );
}
