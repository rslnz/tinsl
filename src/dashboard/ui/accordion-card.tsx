import { type ReactNode, useEffect, useRef, useState } from "react";
import { useScreenNavigation } from "../state/navigation.js";
import { loadCardOpen, saveCardOpen } from "../state/ui-prefs.js";
import { Card } from "./card.js";
import styles from "./card.module.css";
import { IconChevronRight } from "./icons.js";
import { Screen } from "./screen.js";
import { useSheet } from "./use-sheet.js";

interface AccordionCardProps {
  title: string;
  preferenceKey?: string;
  defaultOpen?: boolean;
  forceOpen?: boolean;
  enabled?: boolean;
  summary?: ReactNode;
  actions?: ReactNode;
  toggle?: ReactNode;
  collapsedNote?: ReactNode;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
}

export function AccordionCard(props: AccordionCardProps) {
  return useSheet() ? <SettingRow {...props} /> : <InlineCard {...props} />;
}

function SettingRow({
  title,
  preferenceKey = title,
  enabled = true,
  forceOpen,
  summary,
  actions,
  toggle: quickToggle,
  collapsedNote,
  children,
  onOpenChange,
}: AccordionCardProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  useScreenNavigation(`group:${preferenceKey}`, open && enabled, () => {
    if (enabled) setOpen(true);
  });

  useEffect(() => {
    if (forceOpen) setOpen(true);
    if (!enabled) setOpen(false);
  }, [forceOpen, enabled]);

  function change(next: boolean) {
    setOpen(next);
    onOpenChange?.(next);
  }

  return (
    <section className={styles.row}>
      <button
        type="button"
        className={styles.group}
        aria-label={title}
        ref={trigger}
        disabled={!enabled}
        onClick={() => change(true)}
      >
        <strong>{title}</strong>
        <span className={styles.summary}>{summary}</span>
        {enabled && <IconChevronRight size={14} />}
      </button>
      {collapsedNote}
      {quickToggle}
      {open && enabled && (
        <Screen trigger={trigger} title={title} close={() => change(false)} actions={actions}>
          <div className={styles.body}>{children}</div>
        </Screen>
      )}
    </section>
  );
}

function InlineCard({
  title,
  preferenceKey = title,
  defaultOpen = true,
  forceOpen = false,
  enabled = true,
  summary,
  actions,
  toggle: quickToggle,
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
        {actions ?? quickToggle}
      </span>
    ) : (
      (actions ?? quickToggle)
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
