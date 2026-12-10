import type { ReactNode } from "react";
import styles from "./empty-state.module.css";

interface EmptyStateProps {
  message?: string;
  align?: "start" | "center";
  children?: ReactNode;
}

export function EmptyState({ message, align = "center", children }: EmptyStateProps) {
  const className = align === "start" ? styles.start : styles.center;

  return (
    <div className={`${styles.empty} ${className}`}>
      {message && <p>{message}</p>}
      {children}
    </div>
  );
}
