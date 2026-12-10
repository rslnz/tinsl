import { type ReactNode, useEffect, useRef, useState } from "react";
import { loadCardOpen, saveCardOpen } from "../state/ui-prefs.js";
import { Card } from "./card.js";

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
    <Card
      title={title}
      icon={icon}
      actions={actions}
      expanded={open}
      onToggle={enabled ? toggle : undefined}
    >
      {enabled && open ? children : null}
    </Card>
  );
}
