import { type KeyboardEvent, type PointerEvent, type ReactNode, useRef } from "react";
import { IconButton } from "./icon-button.js";
import { ICON_SIZE, IconReset } from "./icons.js";
import styles from "./scrub-bar.module.css";

export interface ScrubBarProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  defaultValue?: number;
  icon?: ReactNode;
  disabled?: boolean;
  overridden?: boolean;
  formatValue?: (value: number) => string;
  onChange: (value: number) => void;
  onCommit?: (value: number) => void;
  onResetOverride?: () => void;
}

function clampAndStep(raw: number, min: number, max: number, step: number): number {
  const clamped = Math.min(max, Math.max(min, raw));
  const snapped = Math.round((clamped - min) / step) * step + min;
  const decimals = step < 1 ? Math.max(1, String(step).split(".")[1]?.length ?? 1) : 0;
  return Number(Math.min(max, Math.max(min, snapped)).toFixed(decimals));
}

function computeFillStyle(
  value: number,
  min: number,
  max: number,
): {
  left: string;
  width: string;
  zeroPct: number | null;
} {
  const span = max - min || 1;
  if (min < 0 && max > 0) {
    const zeroPct = ((0 - min) / span) * 100;
    const valPct = ((value - min) / span) * 100;
    const left = Math.min(zeroPct, valPct);
    const width = Math.abs(valPct - zeroPct);
    return { left: `${left}%`, width: `${width}%`, zeroPct };
  }

  const pct = ((value - min) / span) * 100;
  return { left: "0%", width: `${Math.max(0, Math.min(100, pct))}%`, zeroPct: null };
}

function valueFromClientX(
  clientX: number,
  left: number,
  width: number,
  min: number,
  max: number,
  step: number,
): number {
  const ratio = Math.max(0, Math.min(1, (clientX - left) / Math.max(1, width)));
  return clampAndStep(min + ratio * (max - min), min, max, step);
}

export function ScrubBar({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  defaultValue,
  icon,
  disabled = false,
  overridden = false,
  formatValue,
  onChange,
  onCommit,
  onResetOverride,
}: ScrubBarProps) {
  const dragRef = useRef<{
    pointerId: number;
    left: number;
    width: number;
    anchorX: number;
    anchorVal: number;
    lastVal: number;
    changed: boolean;
  } | null>(null);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    if (e.detail >= 2 && defaultValue !== undefined) {
      const next = clampAndStep(defaultValue, min, max, step);
      onChange(next);
      onCommit?.(next);
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const initialVal = e.shiftKey
      ? value
      : valueFromClientX(e.clientX, rect.left, rect.width, min, max, step);
    const changed = initialVal !== value;
    if (changed) onChange(initialVal);

    dragRef.current = {
      pointerId: e.pointerId,
      left: rect.left,
      width: Math.max(1, rect.width),
      anchorX: e.clientX,
      anchorVal: initialVal,
      lastVal: initialVal,
      changed,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    let next: number;
    if (e.shiftKey) {
      const dx = e.clientX - drag.anchorX;
      const delta = (dx / Math.max(80, drag.width)) * (max - min) * 0.2;
      next = clampAndStep(drag.anchorVal + delta, min, max, step);
    } else {
      next = valueFromClientX(e.clientX, drag.left, drag.width, min, max, step);
      drag.anchorX = e.clientX;
      drag.anchorVal = next;
    }

    if (next !== drag.lastVal) {
      drag.lastVal = next;
      drag.changed = true;
      onChange(next);
    }
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (drag.changed && onCommit) onCommit(drag.lastVal);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const mult = e.shiftKey ? 10 : 1;
    let delta = 0;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") delta = step * mult;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") delta = -step * mult;
    else return;
    e.preventDefault();
    const next = clampAndStep(value + delta, min, max, step);
    if (next !== value) {
      onChange(next);
      onCommit?.(next);
    }
  };

  const handleDoubleClick = () => {
    if (disabled || defaultValue === undefined) return;
    const next = clampAndStep(defaultValue, min, max, step);
    onChange(next);
    onCommit?.(next);
  };

  const fill = computeFillStyle(value, min, max);
  const display = formatValue ? formatValue(value) : `${value}${unit}`;

  return (
    <div className={styles.wrap}>
      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-disabled={disabled}
        className={`${styles.scrub} ${disabled ? styles.disabled : ""}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
        onDoubleClick={handleDoubleClick}
      >
        <div className={styles.fill} style={{ left: fill.left, width: fill.width }} />
        {fill.zeroPct !== null ? (
          <div className={styles.zero} style={{ left: `${fill.zeroPct}%` }} />
        ) : null}
        <span className={styles.label}>
          {icon}
          <span>{label}</span>
          {overridden ? <span className={styles.dot} /> : null}
        </span>
        <span className={styles.val}>{display}</span>
      </div>
      {overridden && onResetOverride ? (
        <IconButton
          quiet
          type="button"
          title={`Reset ${label} override`}
          aria-label={`Reset ${label} override`}
          onClick={onResetOverride}
        >
          <IconReset size={ICON_SIZE.xs} />
        </IconButton>
      ) : null}
    </div>
  );
}
