import type { KeyboardEvent, ReactNode } from "react";
import { Button } from "./button.js";
import { Popover, PopoverChevron, popoverStyles } from "./popover.js";
import styles from "./select.module.css";

interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  shortLabel?: string;
}

interface SelectProps<T extends string = string> {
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

export function SelectItem({
  selected,
  choose,
  close,
  className = "",
  children,
}: {
  selected: boolean;
  choose: () => void;
  close: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`${popoverStyles.item} ${className}`}
      aria-pressed={selected}
      onKeyDown={moveOptionFocus}
      onClick={() => {
        if (!selected) choose();
        close();
      }}
    >
      {children}
    </button>
  );
}

export function SelectPopover({
  label,
  title = label,
  className = "",
  disabled,
  invalid,
  trigger,
  children,
}: {
  label: string;
  title?: string;
  className?: string;
  disabled?: boolean;
  invalid?: boolean;
  trigger: ReactNode;
  children: (close: () => void) => ReactNode;
}) {
  return (
    <Popover
      matchWidth
      focusOptions
      align="left"
      disabled={disabled}
      title={title}
      className={`${styles.wrap} ${className}`}
      trigger={(props) => (
        <Button
          {...props}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-label={label}
          className={styles.trigger}
        >
          {trigger}
          <PopoverChevron />
        </Button>
      )}
    >
      {children}
    </Popover>
  );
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
    <SelectPopover
      title={label}
      label={`${label}: ${current}`}
      className={className}
      disabled={disabled}
      invalid={invalid}
      trigger={
        <span className={`${styles.value} ${isPlaceholder ? styles.placeholder : ""}`}>
          {selected?.shortLabel ?? current}
        </span>
      }
    >
      {(close) =>
        options.map((option) => (
          <SelectItem
            key={option.value}
            className={styles.option}
            selected={option.value === value}
            choose={() => onChange(option.value)}
            close={close}
          >
            <span>{option.label}</span>
          </SelectItem>
        ))
      }
    </SelectPopover>
  );
}
