import type { ColorOrderMode } from "@tinsl/shared";
import { ICON_SIZE, IconShuffle } from "./icons.js";
import styles from "./order-toggle.module.css";

export interface OrderToggleProps {
  value: ColorOrderMode;
  label: string;
  onChange: (mode: ColorOrderMode) => void;
}

export function OrderToggle({ value, label, onChange }: OrderToggleProps) {
  return (
    <fieldset className={styles.toggle} aria-label={label}>
      <button
        type="button"
        aria-pressed={value === "seq"}
        title="In sequence"
        className={`${styles.btn} ${value === "seq" ? styles.active : ""}`}
        onClick={() => onChange("seq")}
      >
        <span>Seq</span>
      </button>
      <button
        type="button"
        aria-pressed={value === "random"}
        title="Random order"
        className={`${styles.btn} ${value === "random" ? styles.active : ""}`}
        onClick={() => onChange("random")}
      >
        <IconShuffle size={ICON_SIZE.xs} />
        <span>Mix</span>
      </button>
    </fieldset>
  );
}
