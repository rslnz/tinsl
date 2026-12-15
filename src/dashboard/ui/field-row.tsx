import type { ReactNode } from "react";
import styles from "./field-row.module.css";

export interface FieldRowProps {
  label: string;
  labelNote?: ReactNode;
  children?: ReactNode;
}

export function FieldRow({ label, labelNote, children }: FieldRowProps) {
  return (
    <div data-path-field="" className={styles.row}>
      <span className={styles.label}>
        {label}
        {labelNote}
      </span>
      {children}
    </div>
  );
}

export { styles as fieldRowStyles };
