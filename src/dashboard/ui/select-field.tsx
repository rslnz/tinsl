import type { ComponentPropsWithoutRef } from "react";
import styles from "./form.module.css";
import { ICON_SIZE, IconChevronDown } from "./icons.js";

interface SelectFieldProps extends Omit<ComponentPropsWithoutRef<"select">, "className"> {
  label: string;
}

export function SelectField({ label, children, ...props }: SelectFieldProps) {
  return (
    <label className={styles.label}>
      {label}
      <span className={styles.selectWrap}>
        <select {...props} className={`${styles.field} ${styles.select}`}>
          {children}
        </select>
        <IconChevronDown className={styles.selectIcon} size={ICON_SIZE.sm} />
      </span>
    </label>
  );
}
