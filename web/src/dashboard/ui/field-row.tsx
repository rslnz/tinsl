import type { ReactNode } from "react";
import styles from "./field-row.module.css";

export interface FieldRowProps {
  label: string;
  children?: ReactNode;
}

export function FieldRow({ label, children }: FieldRowProps) {
  return (
    <div className={styles.row}>
      <span className={styles.label}>{label}</span>
      {children}
    </div>
  );
}

export { styles as fieldRowStyles };
