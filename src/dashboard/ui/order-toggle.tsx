import type { ReactNode } from "react";
import type { ColorOrderMode } from "../../shared/index.js";
import { IconButton } from "./icon-button.js";
import { IconShuffle } from "./icons.js";
import styles from "./section-header.module.css";

export interface OrderToggleProps {
  value: ColorOrderMode;
  label: string;
  note?: ReactNode;
  onChange: (mode: ColorOrderMode) => void;
}

export function OrderToggle({ value, label, note, onChange }: OrderToggleProps) {
  const active = value === "random";

  return (
    <span className={styles.actions}>
      <IconButton
        title={label === "Color order" ? "Shuffle colors" : "Shuffle shapes"}
        active={active}
        quiet={!active}
        onClick={() => onChange(active ? "seq" : "random")}
      >
        <IconShuffle size={14} />
      </IconButton>

      {note}
    </span>
  );
}
