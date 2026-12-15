import type { ComponentProps, ReactNode } from "react";
import styles from "./action.module.css";

type Props = ComponentProps<"button"> & { icon: ReactNode; danger?: boolean; end?: ReactNode };

export function Action({ icon, children, danger, end, ...props }: Props) {
  return (
    <button type="button" className={styles.action} data-danger={danger} {...props}>
      {icon}
      <span>{children}</span>
      {end}
    </button>
  );
}
