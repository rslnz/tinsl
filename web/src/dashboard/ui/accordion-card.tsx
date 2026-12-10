import { type ReactNode, useEffect, useRef, useState } from "react";
import { loadCardOpen, saveCardOpen } from "../state/ui-prefs.js";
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
  const [open, setOpen] = useState(() => enabled && loadCardOpen(title, defaultOpen));
  const prevEnabledRef = useRef(enabled);

  useEffect(() => {
    if (!prevEnabledRef.current && enabled) {
      setOpen(true);
      saveCardOpen(title, true);
    }

    prevEnabledRef.current = enabled;
  }, [enabled, title]);

  const toggle = () => {
    setOpen((prev) => {
      const next = !prev;
      saveCardOpen(title, next);
      return next;
    });
  };

  return (
    <section className={styles.card}>
      <div className={styles.header}>
        {enabled ? (
          <button type="button" className={styles.titleBtn} aria-expanded={open} onClick={toggle}>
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
