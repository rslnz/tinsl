import type { KeyboardEvent, ReactNode } from "react";
import styles from "./choice-select.module.css";
import { FieldRow } from "./field-row.js";
import { ICON_SIZE, IconCheck } from "./icons.js";
import { Popover, popoverStyles } from "./popover.js";
import headerStyles from "./section-header.module.css";

interface ChoiceSelectProps<T extends string> {
  label: string;
  labelNote?: ReactNode;
  options: readonly { value: T; label: string; icon?: ReactNode }[];
  mixed?: boolean;
  value: T;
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

export function ChoiceSelect<T extends string>({
  label,
  labelNote,
  mixed,
  options,
  value,
  onChange,
}: ChoiceSelectProps<T>) {
  const selected = options.find((option) => option.value === value);
  const current = mixed ? "Mixed" : (selected?.label ?? value);

  return (
    <FieldRow label={label} labelNote={labelNote}>
      <Popover
        triggerQuiet
        triggerChevron
        triggerClassName={styles.trigger}
        focusOptions
        triggerTitle={null}
        triggerLabel={`${label}: ${current}`}
        trigger={current}
      >
        {(close) =>
          options.map((option) => (
            <button
              key={option.value}
              type="button"
              className={popoverStyles.item}
              aria-pressed={!mixed && option.value === value}
              onKeyDown={moveOptionFocus}
              onClick={() => {
                if (mixed || option.value !== value) onChange(option.value);

                close();
              }}
            >
              <span className={headerStyles.labelWithNote}>
                {option.icon}
                {option.label}
              </span>
              {!mixed && option.value === value && <IconCheck size={ICON_SIZE.sm} />}
            </button>
          ))
        }
      </Popover>
    </FieldRow>
  );
}
