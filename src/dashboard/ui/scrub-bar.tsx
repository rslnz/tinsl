import type { KeyboardEvent, PointerEvent, ReactNode } from "react";
import { durationAt, speedPosition, timeAt, timePosition } from "./log-scale.js";
import styles from "./scrub-bar.module.css";
import { ScrubValue } from "./scrub-value.js";
import { SharedButton } from "./shared-button.js";
import { clamp, sliderKeyTarget } from "./slider-math.js";
import { useEditDrag } from "./use-edit-drag.js";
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
  durationScale?: boolean;
  unit?: string;
  defaultValue?: number;
  disabled?: boolean;
  editable?: boolean;
  overridden?: boolean;
  formatValue?: (value: number) => string;
  onChange: (value: number) => void;
  onCommit?: (value: number) => void;
  onResetOverride?: () => void;
}

interface TrackScale {
  min: number;
  max: number;
  step: number;
  keyStep: number;
  value: number;
  scaled: boolean;
  fromTrack: (position: number) => number;
}

function resolveScale({
  value,
  min,
  max,
  step = 1,
  inverseLog,
  durationScale,
}: ScrubBarProps): TrackScale {
  if (durationScale && min >= 0 && max > min) {
    return {
      min: timePosition(min),
      max: timePosition(max),
      step: 1,
      keyStep: 1,
      value: timePosition(value),
      scaled: true,
      fromTrack: timeAt,
    };
  }

  if (inverseLog && min > 0 && max > min) {
    return {
      min: 0,
      max: 100,
      step: 0.1,
      keyStep: 1,
      value: speedPosition(value, min, max),
      scaled: true,
      fromTrack: (position) => durationAt(position, min, max),
    };
  }

  return { min, max, step, keyStep: step, value, scaled: false, fromTrack: (v) => v };
}

function clampAndStep(raw: number, min: number, max: number, step: number): number {
  if (raw >= max) return max;
  const clamped = Math.max(min, raw);
  const snapped = Math.round((clamped - min) / step) * step + min;
  const decimals = step < 1 ? Math.max(1, String(step).split(".")[1]?.length ?? 1) : 0;

  return clamp(Number(snapped.toFixed(decimals)), min, max);
}

function computeFillStyle(value: number, min: number, max: number) {
  const span = max - min || 1;
  if (min < 0 && max > 0) {
    const zeroPct = ((0 - min) / span) * 100;
    const valPct = ((value - min) / span) * 100;
    return {
      left: `${Math.min(zeroPct, valPct)}%`,
      width: `${Math.abs(valPct - zeroPct)}%`,
      zeroPct,
    };
  }

  const pct = ((value - min) / span) * 100;
  return { left: "0%", width: `${clamp(pct, 0, 100)}%`, zeroPct: null };
}

function valueFromClientX(clientX: number, left: number, width: number, scale: TrackScale): number {
  const ratio = clamp((clientX - left) / Math.max(1, width), 0, 1);
  return clampAndStep(
    scale.min + ratio * (scale.max - scale.min),
    scale.min,
    scale.max,
    scale.step,
  );
}

const DRAG_THRESHOLD_PX = 3;

interface ScrubDrag {
  left: number;
  width: number;
  startX: number;
  anchorX: number;
  anchorVal: number;
  initialVal: number;
  clickedVal: number;
  lastVal: number;
  moved: boolean;
  changed: boolean;
  wasMixed: boolean;
  scale: TrackScale;
  change: (pos: number, commit: boolean) => void;
}

function moveSlider(drag: ScrubDrag, e: PointerEvent<HTMLDivElement>) {
  const { scale } = drag;
  const fineDelta =
    ((e.clientX - drag.anchorX) / Math.max(80, drag.width)) * (scale.max - scale.min) * 0.2;
  const next = e.shiftKey
    ? clampAndStep(drag.anchorVal + fineDelta, scale.min, scale.max, scale.step)
    : valueFromClientX(e.clientX, drag.left, drag.width, scale);

  if (!e.shiftKey) {
    drag.anchorX = e.clientX;
    drag.anchorVal = next;
  }

  if (next === drag.lastVal) return;
  drag.lastVal = next;
  drag.changed = true;
  drag.change(next, false);
}

function finishSlider(drag: ScrubDrag, discard?: () => void) {
  if (!drag.changed) return;
  if (!drag.wasMixed && drag.lastVal === drag.initialVal) discard?.();
  else drag.change(drag.lastVal, true);
}

function useScrubDrag(props: ScrubBarProps, scale: TrackScale, isMixed: boolean) {
  const { disabled, defaultValue, overridden, onResetOverride, onChange, onCommit } = props;
  const edit = useEditDrag<ScrubDrag>();
  const hasReset = defaultValue !== undefined || Boolean(overridden && onResetOverride);

  const emitTrack = (pos: number, commit: boolean) => {
    const next = scale.fromTrack(pos);
    if (commit && onCommit) onCommit(next);
    else onChange(next);
  };

  const commitTrack = (pos: number) => {
    if (disabled || (!isMixed && pos === scale.value)) return;
    emitTrack(pos, true);
  };

  const { deferClick, cancelPendingClick } = useScrubClick(commitTrack);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (edit.active.current || !e.isPrimary || disabled || e.button !== 0) return;

    if (e.detail >= 2 && hasReset) {
      cancelPendingClick();
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const clickedVal = e.shiftKey
      ? scale.value
      : valueFromClientX(e.clientX, rect.left, rect.width, scale);

    edit.begin(e, {
      scale,
      change: emitTrack,
      left: rect.left,
      width: Math.max(1, rect.width),
      startX: e.clientX,
      anchorX: e.clientX,
      anchorVal: scale.value,
      initialVal: scale.value,
      clickedVal,
      lastVal: scale.value,
      moved: false,
      changed: false,
      wasMixed: isMixed,
    });
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const drag = edit.active.current;
    if (!drag || !e.currentTarget.hasPointerCapture(e.pointerId)) return;

    if (!drag.moved) {
      if (Math.abs(e.clientX - drag.startX) < DRAG_THRESHOLD_PX) return;
      cancelPendingClick();
      drag.moved = true;
    }

    moveSlider(drag, e);
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const drag = edit.take(e);
    if (!drag) return;
    if (drag.moved) return finishSlider(drag, edit.discard);
    if (!drag.wasMixed && drag.clickedVal === scale.value) return;

    if (hasReset) deferClick(e.currentTarget, drag.clickedVal);
    else commitTrack(drag.clickedVal);
  };

  return {
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel: edit.cancel,
    cancelPendingClick,
  };
}

function scrubActions(props: ScrubBarProps, scale: TrackScale, isMixed: boolean) {
  const { disabled, min, max, step = 1, value, defaultValue, onResetOverride, overridden } = props;
  const commit = props.onCommit ?? props.onChange;
  const commitRaw = (raw: number, always = false) => {
    const next = scale.scaled ? clamp(raw, min, max) : clampAndStep(raw, min, max, step);
    if (!always && !isMixed && next === value) return;
    commit(next);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;

    const target = sliderKeyTarget(
      e.key,
      scale.value,
      scale.min,
      scale.max,
      scale.keyStep,
      e.shiftKey,
    );

    if (target === undefined) return;

    e.preventDefault();
    const pos = clampAndStep(target, scale.min, scale.max, scale.keyStep);
    if (isMixed || pos !== scale.value) {
      const next = scale.fromTrack(pos);
      commit(next);
    }
  };

  const handleDoubleClick = () => {
    if (disabled) return;
    if (overridden && onResetOverride) return onResetOverride();
    if (defaultValue !== undefined) commitRaw(defaultValue, true);
  };

  return { commitRaw, handleKeyDown, handleDoubleClick };
}

function ScrubTrack({
  props,
  display,
  scale,
  actions: { handleKeyDown, handleDoubleClick },
}: {
  props: ScrubBarProps;
  display: string;
  scale: TrackScale;
  actions: ReturnType<typeof scrubActions>;
}) {
  const { disabled = false, label, min, max, value, formatValue } = props;
  const drag = useScrubDrag(props, scale, display === "Mixed");
  const thumb = clamp(((scale.value - scale.min) / (scale.max - scale.min || 1)) * 100, 0, 100);
  const fill = computeFillStyle(scale.value, scale.min, scale.max);

  return (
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
      onPointerDown={drag.handlePointerDown}
      onPointerMove={drag.handlePointerMove}
      onPointerUp={drag.handlePointerUp}
      onPointerCancel={drag.handlePointerCancel}
      onLostPointerCapture={drag.handlePointerCancel}
      onKeyDown={handleKeyDown}
      onDoubleClick={() => {
        drag.cancelPendingClick();
        handleDoubleClick();
      }}
    >
      <div className={styles.fill} style={{ left: fill.left, width: fill.width }} />

      {fill.zeroPct !== null ? (
        <div className={styles.zero} style={{ left: `${fill.zeroPct}%` }} />
      ) : null}
      {max > min && (
        <span
          className={styles.thumb}
          style={{ left: `clamp(6px, ${thumb}%, calc(100% - 6px))` }}
          aria-hidden="true"
        />
      )}
    </div>
  );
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
    overridden,
    formatValue,
    onResetOverride,
  } = props;

  const scale = resolveScale(props);
  const display = formatValue ? formatValue(value) : `${value}${unit}`;
  const actions = scrubActions(props, scale, display === "Mixed");

  return (
    <div className={styles.wrap}>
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
            durationScale={props.durationScale}
            min={min}
            max={max}
            disabled={disabled || !editable}
            commit={actions.commitRaw}
          />
        </div>

        <ScrubTrack props={props} display={display} scale={scale} actions={actions} />
      </div>
    </div>
  );
}
