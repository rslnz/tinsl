import type { ReactNode } from "react";
import { Button } from "./button.js";
import styles from "./choice-select.module.css";
import { FieldRow } from "./field-row.js";
import { ICON_SIZE, IconCheck } from "./icons.js";
import { Popover, PopoverChevron } from "./popover.js";
import { SelectItem } from "./select.js";

interface ChoiceSelectProps<T extends string> {
  label: string;
  labelNote?: ReactNode;
  options: readonly { value: T; label: string; icon?: ReactNode }[];
  mixed?: boolean;
  value: T;
  onChange: (value: T) => void;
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
        title={label}
        className={styles.wrap}
        focusOptions
        trigger={(trigger) => (
          <Button {...trigger} quiet className={styles.trigger} aria-label={`${label}: ${current}`}>
            <span className={styles.value}>{current}</span>
            <PopoverChevron />
          </Button>
        )}
      >
        {(close) =>
          options.map((option) => {
            const active = !mixed && option.value === value;
            return (
              <SelectItem
                key={option.value}
                selected={active}
                choose={() => onChange(option.value)}
                close={close}
              >
                <span className={styles.option}>
                  {option.icon}
                  {option.label}
                </span>
                {active && <IconCheck size={ICON_SIZE.sm} />}
              </SelectItem>
            );
          })
        }
      </Popover>
    </FieldRow>
  );
}
