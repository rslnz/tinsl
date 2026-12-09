import type { ReactNode } from "react";
import styles from "./icon-button.module.css";

export interface IconButtonProps {
  title: string;
  active?: boolean;
  danger?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  children: ReactNode;
}

export function IconButton({
  title,
  active = false,
  danger = false,
  disabled = false,
  onClick,
  children,
}: IconButtonProps) {
  const cls = [styles.btn, active ? styles.active : "", danger ? styles.danger : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type="button"
      className={cls}
      title={title}
      aria-label={title}
      aria-pressed={active || undefined}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
