import { type KeyboardEvent, type PointerEvent, type ReactNode, useRef, useState } from "react";
import { durationAt, speedPosition } from "./log-scale.js";
import styles from "./scrub-bar.module.css";
import { SharedButton } from "./shared-button.js";
import { useScrubClick } from "./use-scrub-click.js";

interface ScrubBarProps {
  label: string;
  labelNote?: ReactNode;
  labelControl?: ReactNode;
  value: number;
  min: number;
  max: number;
  step?: number;
  inverseLog?: boolean;
  unit?: string;
  defaultValue?: number;
  disabled?: boolean;
  editable?: boolean;
  noFill?: boolean;
  overridden?: boolean;
  formatValue?: (value: number) => string;
  onChange: (value: number) => void;
  onCommit?: (value: number) => void;
  onResetOverride?: () => void;
}

function clampAndStep(raw: number, min: number, max: number, step: number): number {
  if (raw >= max) return max;
  const clamped = Math.max(min, raw);
  const snapped = Math.round((clamped - min) / step) * step + min;
  const decimals = step < 1 ? Math.max(1, String(step).split(".")[1]?.length ?? 1) : 0;

  return Math.min(max, Math.max(min, Number(snapped.toFixed(decimals))));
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

export function ScrubValue({
  label,
  value,
  display,
  min,
  max,
  disabled,
  commit,
}: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  disabled: boolean;
  commit: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);

  function finish(save: boolean) {
    if (draft === null) return;

    const number = Number(draft.trim().replace(",", "."));

    if (save && draft.trim() && Number.isFinite(number)) {
      commit(Math.min(max, Math.max(min, number)));
    }

    setDraft(null);
  }

  if (disabled) return <span className={styles.val}>{display}</span>;

  if (draft !== null) {
    return (
      <input
        ref={(input) => {
          if (input && input !== document.activeElement) {
            input.focus();
            input.select();
          }
        }}
        type="text"
        inputMode="decimal"
        aria-label={`Set ${label} value`}
        className={`${styles.val} ${styles.valueInput}`}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => finish(true)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== "Escape") return;

          event.preventDefault();
          event.stopPropagation();
          finish(event.key === "Enter");
          requestAnimationFrame(() => button.current?.focus());
        }}
      />
    );
  }

  return (
    <button
      ref={button}
      type="button"
      className={`${styles.val} ${styles.valueButton}`}
      aria-label={`Edit ${label} value: ${display}`}
      onClick={() => setDraft(String(value))}
    >
      {display}
    </button>
  );
}

const DRAG_THRESHOLD_PX = 3;

function useScrubDrag({
  value,
  min,
  max,
  step = 1,
  onChange,
  onCommit,
  disabled,
  defaultValue,
  overridden,
  onResetOverride,
}: ScrubBarProps) {
  const dragRef = useRef<{
    pointerId: number;
    left: number;
    width: number;
    startX: number;
    anchorX: number;
    anchorVal: number;
    clickedVal: number;
    lastVal: number;
    moved: boolean;
    changed: boolean;
  } | null>(null);
  const hasReset = defaultValue !== undefined || Boolean(overridden && onResetOverride);
  const commit = (next: number) => {
    if (disabled || next === value) return;
    onChange(next);
    onCommit?.(next);
  };

  const { deferClick, cancelPendingClick } = useScrubClick(commit);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;

    if (e.detail >= 2 && hasReset) {
      cancelPendingClick();
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const clickedVal = e.shiftKey
      ? value
      : valueFromClientX(e.clientX, rect.left, rect.width, min, max, step);

    dragRef.current = {
      pointerId: e.pointerId,
      left: rect.left,
      width: Math.max(1, rect.width),
      startX: e.clientX,
      anchorX: e.clientX,
      anchorVal: value,
      clickedVal,
      lastVal: value,
      moved: false,
      changed: false,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    if (!drag.moved) {
      if (Math.abs(e.clientX - drag.startX) < DRAG_THRESHOLD_PX) return;
      cancelPendingClick();
      drag.moved = true;
    }

    const fineDelta = ((e.clientX - drag.anchorX) / Math.max(80, drag.width)) * (max - min) * 0.2;
    const next = e.shiftKey
      ? clampAndStep(drag.anchorVal + fineDelta, min, max, step)
      : valueFromClientX(e.clientX, drag.left, drag.width, min, max, step);

    if (!e.shiftKey) {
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

    if (drag.moved) {
      if (drag.changed) onCommit?.(drag.lastVal);
      return;
    }

    if (e.type === "pointercancel" || drag.clickedVal === value) return;
    if (hasReset) deferClick(e.currentTarget, drag.clickedVal);
    else commit(drag.clickedVal);
  };

  return { handlePointerDown, handlePointerMove, handlePointerUp, cancelPendingClick };
}

function scrubActions({
  value,
  min,
  max,
  step = 1,
  onChange,
  onCommit,
  disabled,
  defaultValue,
  overridden,
  onResetOverride,
}: ScrubBarProps) {
  function scrubKeyTarget(
    key: string,
    value: number,
    min: number,
    max: number,
    step: number,
    shift: boolean,
  ): number | undefined {
    const delta = step * (shift ? 10 : 1);
    if (key === "ArrowRight" || key === "ArrowUp") return value + delta;
    if (key === "ArrowLeft" || key === "ArrowDown") return value - delta;
    if (key === "Home") return min;
    if (key === "End") return max;
    return undefined;
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const target = scrubKeyTarget(e.key, value, min, max, step, e.shiftKey);
    if (target === undefined) return;

    e.preventDefault();
    const next = clampAndStep(target, min, max, step);

    if (next !== value) {
      onChange(next);
      onCommit?.(next);
    }
  };

  const handleDoubleClick = () => {
    if (disabled) return;
    if (overridden && onResetOverride) return onResetOverride();
    if (defaultValue === undefined) return;

    const next = clampAndStep(defaultValue, min, max, step);
    onChange(next);
    onCommit?.(next);
  };

  return { handleKeyDown, handleDoubleClick };
}

function trackProps(props: ScrubBarProps): ScrubBarProps {
  const { inverseLog, min, max, value, onChange, onCommit, defaultValue } = props;
  if (!inverseLog || min <= 0 || max <= min) return props;
  return {
    ...props,
    min: 0,
    max: 100,
    step: 0.1,
    value: speedPosition(value, min, max),
    defaultValue: defaultValue === undefined ? undefined : speedPosition(defaultValue, min, max),
    onChange: (position) => onChange(durationAt(position, min, max)),
    onCommit: (position) => onCommit?.(durationAt(position, min, max)),
  };
}

export function ScrubBar(props: ScrubBarProps) {
  const {
    label,
    labelNote,
    labelControl,
    value,
    min,
    max,
    unit = "",
    disabled = false,
    editable = true,
    noFill = false,
    overridden,
    formatValue,
    onChange,
    onCommit,
    onResetOverride,
  } = props;

  const track = trackProps(props);
  const { handlePointerDown, handlePointerMove, handlePointerUp, cancelPendingClick } =
    useScrubDrag(track);

  const { handleKeyDown, handleDoubleClick } = scrubActions(
    track === props ? props : { ...track, step: 1 },
  );

  const ratio = (track.value - track.min) / (track.max - track.min || 1);
  const thumb = Math.max(0, Math.min(100, ratio * 100));
  const fill = computeFillStyle(track.value, track.min, track.max);
  const display = formatValue ? formatValue(value) : `${value}${unit}`;

  return (
    <div data-path-field="" className={styles.wrap}>
      <div className={styles.control}>
        <div className={styles.heading}>
          <span className={styles.label}>
            {labelControl ?? <span>{label}</span>}
            {labelNote}
            {overridden && onResetOverride && (
              <SharedButton label={label.toLowerCase()} onClick={onResetOverride} />
            )}
          </span>
          <ScrubValue
            label={label}
            value={value}
            display={display}
            min={min}
            max={max}
            disabled={disabled || !editable}
            commit={(next) => {
              if (next === value) return;

              onChange(next);
              onCommit?.(next);
            }}
          />
        </div>

        <div
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label={label}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          aria-valuetext={formatValue ? display : undefined}
          aria-disabled={disabled}
          className={`${styles.scrub} ${disabled ? styles.disabled : ""}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={handleKeyDown}
          onDoubleClick={() => {
            cancelPendingClick();
            handleDoubleClick();
          }}
        >
          {!noFill && (
            <div className={styles.fill} style={{ left: fill.left, width: fill.width }} />
          )}

          {!noFill && fill.zeroPct !== null ? (
            <div className={styles.zero} style={{ left: `${fill.zeroPct}%` }} />
          ) : null}
          {max > min && (
            <span
              className={styles.thumb}
              style={{ left: `clamp(5px, ${thumb}%, calc(100% - 5px))` }}
              aria-hidden="true"
            />
          )}
        </div>
      </div>
    </div>
  );
}
