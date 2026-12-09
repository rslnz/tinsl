import type { ReactNode } from "react";
import styles from "./card.module.css";

export interface CardProps {
  title?: string;
  icon?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}

export function Card({ title, icon, actions, children, className }: CardProps) {
  return (
    <section className={`${styles.card} ${className ?? ""}`}>
      {title || actions ? (
        <div className={styles.header}>
          <div className={styles.title}>
            {icon}
            {title ? <span>{title}</span> : null}
          </div>
          {actions}
        </div>
      ) : null}
      {children ? <div className={styles.body}>{children}</div> : null}
    </section>
  );
}
