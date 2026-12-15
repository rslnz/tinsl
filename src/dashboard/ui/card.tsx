import type { ReactNode } from "react";
import styles from "./card.module.css";
import { DisclosureChevron } from "./disclosure-chevron.js";

export interface CardProps {
  title?: string;
  icon?: ReactNode;
  titleNote?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  onToggle?: () => void;
  expanded?: boolean;
}

export function Card({
  title,
  icon,
  titleNote,
  actions,
  children,
  className,
  onToggle,
  expanded,
}: CardProps) {
  const heading = (
    <>
      {icon}
      {title && <span>{title}</span>}
    </>
  );

  const titleControl = onToggle ? (
    <button type="button" className={styles.titleBtn} aria-expanded={expanded} onClick={onToggle}>
      <DisclosureChevron open={Boolean(expanded)} />
      {heading}
    </button>
  ) : (
    <h3 className={styles.title} data-inactive={expanded === false}>
      {expanded === false && (
        <span className={styles.inactiveChevron} aria-hidden="true">
          <DisclosureChevron open={false} />
        </span>
      )}
      {heading}
    </h3>
  );

  return (
    <section className={`${styles.card} ${className ?? ""}`}>
      {(title || icon || actions) && (
        <div className={styles.header}>
          {titleNote ? (
            <div className={styles.titleWithNote}>
              {titleControl}
              {titleNote}
            </div>
          ) : (
            titleControl
          )}
          {actions && <div className={styles.actions}>{actions}</div>}
        </div>
      )}
      {children && <div className={styles.body}>{children}</div>}
    </section>
  );
}
