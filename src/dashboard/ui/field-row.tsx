import type { ReactNode } from "react";
import styles from "./field-row.module.css";

interface FieldRowProps {
  label: ReactNode;
  labelNote?: ReactNode;
  children?: ReactNode;
}

export function FieldRow({ label, labelNote, children }: FieldRowProps) {
  return (
    <div className={styles.row}>
      <div className={styles.label}>
        {label}
        {labelNote}
      </div>
      {children}
    </div>
  );
}
