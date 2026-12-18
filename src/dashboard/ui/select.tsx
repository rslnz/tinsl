import type { KeyboardEvent } from "react";
import { Popover, popoverStyles } from "./popover.js";
import styles from "./select.module.css";

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  shortLabel?: string;
}

export interface SelectProps<T extends string = string> {
  label: string;
  options: readonly SelectOption<T>[];
  value: T;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
  onChange: (value: T) => void;
}

function moveOptionFocus(event: KeyboardEvent<HTMLButtonElement>) {
  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;

  const button = event.currentTarget;
  const next =
    event.key === "ArrowDown"
      ? (button.nextElementSibling ?? button.parentElement?.firstElementChild)
      : (button.previousElementSibling ?? button.parentElement?.lastElementChild);

  if (next instanceof HTMLButtonElement) {
    event.preventDefault();
    next.focus();
  }
}

export function Select<T extends string = string>({
  label,
  options,
  value,
  placeholder,
  disabled,
  invalid,
  className,
  onChange,
}: SelectProps<T>) {
  const selected = options.find((option) => option.value === value);
  const current = selected?.label ?? placeholder ?? value;
  const isPlaceholder = !selected && Boolean(placeholder);

  return (
    <Popover
      triggerChevron
      matchWidth
      focusOptions
      align="left"
      disabled={disabled}
      invalid={invalid}
      wrapClassName={`${styles.wrap} ${className ?? ""}`}
      triggerClassName={styles.trigger}
      triggerTitle={null}
      triggerLabel={`${label}: ${current}`}
      trigger={
        <span className={`${styles.value} ${isPlaceholder ? styles.placeholder : ""}`}>
          {selected?.shortLabel ?? current}
        </span>
      }
    >
      {(close) =>
        options.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`${popoverStyles.item} ${styles.option}`}
            aria-pressed={option.value === value}
            onKeyDown={moveOptionFocus}
            onClick={() => {
              if (option.value !== value) onChange(option.value);

              close();
            }}
          >
            <span>{option.label}</span>
          </button>
        ))
      }
    </Popover>
  );
}
