import type { ReactNode } from "react";
import { DisclosureChevron } from "./ui/disclosure-chevron.js";
import styles from "./ui/section-header.module.css";

interface SidebarSectionHeaderProps {
  title: string;
  expanded: boolean;
  onToggle: () => void;
  contentId?: string;
  children: ReactNode;
}

export function SidebarSectionHeader({
  title,
  expanded,
  onToggle,
  contentId,
  children,
}: SidebarSectionHeaderProps) {
  return (
    <div className={`${styles.row} ${styles.sidebarSection}`}>
      <h2 className={`${styles.title} ${styles.disclosureHeading}`}>
        <button
          type="button"
          className={styles.disclosure}
          aria-expanded={expanded}
          aria-controls={expanded ? contentId : undefined}
          onClick={onToggle}
        >
          <DisclosureChevron open={expanded} />
          <span>{title}</span>
        </button>
      </h2>
      <div className={styles.actions}>{children}</div>
    </div>
  );
}
