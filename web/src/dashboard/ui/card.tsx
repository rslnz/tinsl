import type { ReactNode } from "react";
import styles from "./card.module.css";
import { DisclosureChevron } from "./disclosure-chevron.js";

export interface CardProps {
  title?: string;
  icon?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  onToggle?: () => void;
  expanded?: boolean;
}

export function Card({ title, icon, actions, children, className, onToggle, expanded }: CardProps) {
  const heading = (
    <>
      {icon}
      {title && <span>{title}</span>}
    </>
  );

  return (
    <section className={`${styles.card} ${className ?? ""}`}>
      {(title || icon || actions) && (
        <div className={styles.header}>
          {onToggle ? (
            <button
              type="button"
              className={styles.titleBtn}
              aria-expanded={expanded}
              onClick={onToggle}
            >
              <DisclosureChevron open={Boolean(expanded)} />
              {heading}
            </button>
          ) : (
            <h3 className={styles.title}>{heading}</h3>
          )}
          {actions}
        </div>
      )}
      {children && <div className={styles.body}>{children}</div>}
    </section>
  );
}
