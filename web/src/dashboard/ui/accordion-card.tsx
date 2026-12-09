import { type ReactNode, useEffect, useRef, useState } from "react";
import styles from "./card.module.css";
import { DisclosureChevron } from "./disclosure-chevron.js";

export interface AccordionCardProps {
  title: string;
  icon?: ReactNode;
  defaultOpen?: boolean;
  enabled?: boolean;
  actions?: ReactNode;
  children?: ReactNode;
}

export function AccordionCard({
  title,
  icon,
  defaultOpen = true,
  enabled = true,
  actions,
  children,
}: AccordionCardProps) {
  const [open, setOpen] = useState(defaultOpen && enabled);
  const prevEnabledRef = useRef(enabled);

  useEffect(() => {
    if (!prevEnabledRef.current && enabled) {
      setOpen(true);
    }
    prevEnabledRef.current = enabled;
  }, [enabled]);

  return (
    <section className={styles.card}>
      <div className={styles.header}>
        {enabled ? (
          <button
            type="button"
            className={styles.titleBtn}
            aria-expanded={open}
            onClick={() => setOpen((prev) => !prev)}
          >
            <DisclosureChevron open={open} />
            {icon}
            <span>{title}</span>
          </button>
        ) : (
          <div className={styles.title}>
            {icon}
            <span>{title}</span>
          </div>
        )}
        {actions}
      </div>
      {enabled && open && children ? <div className={styles.body}>{children}</div> : null}
    </section>
  );
}
