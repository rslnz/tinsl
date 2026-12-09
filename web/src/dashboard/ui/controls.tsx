import { type ReactNode, useEffect, useRef, useState } from "react";
import styles from "./controls.module.css";
import { IconChevronDown, IconChevronRight } from "./icons.js";

export interface CardProps {
  title?: string;
  icon?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Card({ title, icon, actions, children, className }: CardProps) {
  return (
    <section className={`${styles.card} ${className ?? ""}`}>
      {title || actions ? (
        <div className={styles.cardHeader}>
          <div className={styles.cardTitle}>
            {icon}
            {title ? <span>{title}</span> : null}
          </div>
          {actions}
        </div>
      ) : null}
      <div className={styles.cardBody}>{children}</div>
    </section>
  );
}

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
      <div className={styles.cardHeader}>
        <button
          type="button"
          className={styles.cardTitleBtn}
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
        >
          {open ? <IconChevronDown size={14} /> : <IconChevronRight size={14} />}
          {icon}
          <span>{title}</span>
        </button>
        {actions}
      </div>
      {open ? <div className={styles.cardBody}>{children}</div> : null}
    </section>
  );
}

export interface IconButtonProps {
  title: string;
  active?: boolean;
  danger?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  children: ReactNode;
}

export function IconButton({
  title,
  active = false,
  danger = false,
  disabled = false,
  onClick,
  children,
}: IconButtonProps) {
  const cls = [
    styles.iconBtn,
    active ? styles.iconBtnActive : "",
    danger ? styles.iconBtnDanger : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type="button"
      className={cls}
      title={title}
      aria-label={title}
      aria-pressed={active || undefined}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export interface SwitchProps {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}

export function Switch({ checked, label, onChange }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`${styles.switch} ${checked ? styles.switchOn : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span className={styles.switchThumb} />
    </button>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label?: string;
  title?: string;
  icon?: ReactNode;
}

export interface SegmentedProps<T extends string> {
  value: T;
  options: readonly SegmentedOption<T>[];
  columns?: number;
  onChange: (value: T) => void;
}

export function Segmented<T extends string>({
  value,
  options,
  columns,
  onChange,
}: SegmentedProps<T>) {
  const cols = columns ?? options.length;
  return (
    <div
      className={styles.segmented}
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            title={opt.title ?? opt.label}
            aria-pressed={active}
            className={`${styles.segBtn} ${active ? styles.segBtnActive : ""}`}
            onClick={() => onChange(opt.value)}
          >
            {opt.icon}
            {opt.label ? <span>{opt.label}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export interface PopoverProps {
  trigger: ReactNode;
  align?: "left" | "right";
  children: (close: () => void) => ReactNode;
}

export function Popover({ trigger, align = "right", children }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className={styles.popoverWrap}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((prev) => !prev)}>
        {trigger}
      </button>
      {open ? (
        <div className={`${styles.popoverMenu} ${align === "left" ? styles.popoverLeft : ""}`}>
          {children(() => setOpen(false))}
        </div>
      ) : null}
    </div>
  );
}

export { styles as controlStyles };
