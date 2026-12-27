import type { KeyboardEvent, PointerEvent } from "react";
import { FieldRow } from "../ui/field-row.js";
import { ScrubValue } from "../ui/scrub-value.js";
import { sliderKeyTarget } from "../ui/slider-math.js";
import { useEditDrag } from "../ui/use-edit-drag.js";
import styles from "./inspectors.module.css";

interface Props {
  label: "Tilt" | "Direction";
  disabled?: boolean;
  mixed?: boolean;
  value: number;
  update: (value: number, record: boolean) => void;
}

function angle(event: PointerEvent<HTMLDivElement>, offset: number, rect: DOMRect) {
  const x = event.clientX - rect.left - rect.width / 2;
  const y = event.clientY - rect.top - rect.height / 2;
  if (Math.hypot(x, y) < 4) return;
  const degrees = (Math.atan2(x, -y) * 180) / Math.PI;
  const step = event.shiftKey ? 15 : 1;
  const snapped = Math.round(degrees / step) * step;
  return offset ? (snapped + offset) % 360 : snapped;
}

function wrapAngle(target: number, min: number, max: number) {
  if (target > max) return target - 360;
  if (target < min) return target + 360;
  return target;
}

function useAngleDrag({
  value,
  offset,
  min,
  max,
  mixed,
  disabled,
  update,
}: {
  value: number;
  offset: number;
  min: number;
  max: number;
  mixed?: boolean;
  disabled: boolean;
  update: (value: number, record: boolean) => void;
}) {
  const edit = useEditDrag<{
    id: number;
    update: Props["update"];
    rect: DOMRect;
    initial: number;
    last: number;
    changed: boolean;
    mixed: boolean;
  }>();
  const start = edit.active;

  function finish(event: PointerEvent<HTMLDivElement>) {
    const active = edit.take(event);
    if (!active?.changed) return;
    if (!active.mixed && active.last === active.initial) edit.discard?.();
    else active.update(active.last, true);
  }

  function drag(event: PointerEvent<HTMLDivElement>, record = false) {
    const active = start.current;
    if (
      !active ||
      active.id !== event.pointerId ||
      !event.currentTarget.hasPointerCapture(active.id)
    )
      return;

    const next = angle(event, offset, active.rect);
    if (next !== undefined && (next !== active.last || (active.mixed && !active.changed))) {
      active.last = next;
      active.changed = true;
      if (!record) active.update(next, false);
    }

    if (record) finish(event);
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (start.current || disabled || e.button !== 0 || !e.isPrimary) return;

    edit.begin(e, {
      update,
      id: e.pointerId,
      rect: e.currentTarget.getBoundingClientRect(),
      initial: value,
      last: value,
      changed: false,
      mixed: !!mixed,
    });

    e.currentTarget.focus();
    drag(e);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (start.current) return;

    const target = sliderKeyTarget(event.key, value, min, max, event.shiftKey ? 15 : 1);
    if (target === undefined) return;
    event.preventDefault();
    if (target === value && !mixed) return;
    update(wrapAngle(target, min, max), true);
  }

  return {
    onPointerDown,
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => drag(e),
    onPointerUp: (e: PointerEvent<HTMLDivElement>) => drag(e, true),
    onPointerCancel: edit.cancel,
    onLostPointerCapture: edit.cancel,
    onKeyDown: disabled ? undefined : onKeyDown,
  };
}

export function AngleDial({ label, value, update, mixed, disabled = false }: Props) {
  const direction = label === "Direction";
  // Point beams use the downward axis as zero. Tilt starts at the upward normal.
  const offset = direction ? 180 : 0;
  const min = direction ? 0 : -180;
  const max = direction ? 359 : 180;
  const handlers = useAngleDrag({ value, offset, min, max, mixed, disabled, update });

  return (
    <FieldRow label={label}>
      <div className={styles.angleControl}>
        <ScrubValue
          label={label}
          value={value}
          display={mixed ? "Mixed" : `${value}°`}
          min={min}
          max={max}
          disabled={disabled}
          commit={(v) => update(Math.round(v), true)}
        />
        <div
          role="slider"
          aria-label={label}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          aria-valuetext={mixed ? "Mixed" : `${value}°`}
          aria-disabled={disabled}
          tabIndex={disabled ? -1 : 0}
          className={styles.angleDial}
          title={
            disabled
              ? "Reduce Beam angle below 360° to aim the light"
              : "Drag to rotate · Shift for 15° steps"
          }
          {...handlers}
        >
          <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
            <circle cx="16" cy="16" r="14.5" fill="var(--input-bg)" stroke="var(--line)" />
            {!direction && (
              <path
                d="M5 16H27"
                stroke="var(--text-3)"
                strokeOpacity="0.45"
                strokeLinecap="round"
              />
            )}
            <g transform={`rotate(${value + offset} 16 16)`} fill="currentColor">
              <polygon points="16,4 18.2,16 13.8,16" />
              <circle cx="16" cy="16" r="2.2" />
            </g>
          </svg>
        </div>
      </div>
    </FieldRow>
  );
}
