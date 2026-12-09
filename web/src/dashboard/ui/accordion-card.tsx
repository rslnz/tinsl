import { type ReactNode, useState } from "react";
import styles from "./card.module.css";
import { DisclosureChevron } from "./disclosure-chevron.js";

export interface AccordionCardProps {
  title: string;
  icon?: ReactNode;
  defaultOpen?: boolean;
  actions?: ReactNode;
  children: ReactNode;
}

export function AccordionCard({
  title,
  icon,
  defaultOpen = true,
  actions,
  children,
}: AccordionCardProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className={styles.card}>
      <div className={styles.header}>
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
        {actions}
      </div>
      {open ? <div className={styles.body}>{children}</div> : null}
    </section>
  );
}
