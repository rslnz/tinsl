import { type ReactNode, useEffect, useRef, useState } from "react";
import { loadCardOpen, saveCardOpen } from "../state/ui-prefs.js";
import { Card } from "./card.js";
import styles from "./card.module.css";

export interface AccordionCardProps {
  title: string;
  preferenceKey?: string;
  defaultOpen?: boolean;
  forceOpen?: boolean;
  enabled?: boolean;
  summary?: ReactNode;
  actions?: ReactNode;
  collapsedNote?: ReactNode;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
}

export function AccordionCard({
  title,
  preferenceKey = title,
  defaultOpen = true,
  forceOpen = false,
  enabled = true,
  summary,
  actions,
  collapsedNote,
  onOpenChange,
  children,
}: AccordionCardProps) {
  const [open, setOpen] = useState(
    () => enabled && (forceOpen || loadCardOpen(preferenceKey, defaultOpen)),
  );
  const prevEnabledRef = useRef(enabled);
  const prevForceRef = useRef(forceOpen);

  useEffect(() => {
    if ((!prevEnabledRef.current && enabled) || (!prevForceRef.current && forceOpen)) {
      setOpen(true);
      saveCardOpen(preferenceKey, true);
    }

    prevEnabledRef.current = enabled;
    prevForceRef.current = forceOpen;
  }, [enabled, forceOpen, preferenceKey]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    saveCardOpen(preferenceKey, next);
    onOpenChange?.(next);
  };

  const headerActions =
    (!open || !enabled) && summary ? (
      <span className={styles.summaryRow}>
        <span className={styles.summary}>{summary}</span>
        {actions}
      </span>
    ) : (
      actions
    );

  return (
    <Card
      title={title}
      titleNote={enabled && open ? undefined : collapsedNote}
      actions={headerActions}
      expanded={open}
      onToggle={enabled ? toggle : undefined}
    >
      {enabled && open ? children : null}
    </Card>
  );
}
