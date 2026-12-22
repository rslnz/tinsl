import { type KeyboardEvent, type PointerEvent, useRef } from "react";
import { FieldRow } from "../ui/field-row.js";
import { ScrubValue } from "../ui/scrub-value.js";
import styles from "./inspectors.module.css";

interface Props {
  label: "Tilt" | "Direction";
  disabled?: boolean;
  mixed?: boolean;
  discard: () => void;
  value: number;
  update: (value: number, record: boolean) => void;
}

function angle(event: PointerEvent<HTMLDivElement>, offset: number) {
  const rect = event.currentTarget.getBoundingClientRect();
  const x = event.clientX - rect.left - rect.width / 2,
    y = event.clientY - rect.top - rect.height / 2;
  if (Math.hypot(x, y) < 4) return;
  const degrees = (Math.atan2(x, -y) * 180) / Math.PI;
  const step = event.shiftKey ? 15 : 1;
  const snapped = Math.round(degrees / step) * step;
  return offset ? (snapped + offset) % 360 : snapped;
}

export function AngleDial({ label, value, update, mixed, discard, disabled = false }: Props) {
  const direction = label === "Direction";
  // Point beams use the downward axis as zero. Tilt starts at the upward normal.
  const offset = direction ? 180 : 0;
  const min = direction ? 0 : -180;
  const max = direction ? 359 : 180;
  const start = useRef<{
    id: number;
    initial: number;
    last: number;
    changed: boolean;
    mixed: boolean;
  } | null>(null);

  function cancel(event?: PointerEvent<HTMLDivElement>) {
    if (event && start.current?.id !== event.pointerId) return;
    const active = start.current;
    start.current = null;
    if (active?.changed) discard();
  }

  function drag(event: PointerEvent<HTMLDivElement>, record = false) {
    const active = start.current;
    if (
      !active ||
      active.id !== event.pointerId ||
      !event.currentTarget.hasPointerCapture(active.id)
    )
      return;
    const next = angle(event, offset);
    if (next !== undefined && (next !== active.last || (active.mixed && !active.changed))) {
      active.last = next;
      active.changed = true;
      if (!record) update(next, false);
    }

    if (record) finish();
  }

  function finish() {
    const active = start.current;
    start.current = null;
    if (!active?.changed) return;
    if (!active.mixed && active.last === active.initial) discard();
    else update(active.last, true);
  }

  function cancelKey(event: KeyboardEvent<HTMLDivElement>, id: number) {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    cancel();
    if (event.currentTarget.hasPointerCapture(id)) event.currentTarget.releasePointerCapture(id);
  }

  function key(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 15 : 1;
    const delta: Record<string, number> = {
      ArrowLeft: -step,
      ArrowDown: -step,
      ArrowRight: step,
      ArrowUp: step,
      Home: min - value,
      End: max - value,
    };
    if (start.current) return cancelKey(event, start.current.id);

    const change = delta[event.key];
    if (change === undefined) return;
    event.preventDefault();
    if (!change) return;
    const next = value + change;
    update(next > max ? next - 360 : next < min ? next + 360 : next, true);
  }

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
          onPointerDown={(e) => {
            if (start.current || disabled || e.button !== 0 || !e.isPrimary) return;
            start.current = {
              id: e.pointerId,
              initial: value,
              last: value,
              changed: false,
              mixed: !!mixed,
            };
            e.currentTarget.focus();
            e.currentTarget.setPointerCapture(e.pointerId);
            drag(e);
          }}
          onPointerMove={(e) => {
            if (start.current !== null) drag(e);
          }}
          onPointerUp={(e) => {
            if (start.current !== null) drag(e, true);
          }}
          onPointerCancel={cancel}
          onLostPointerCapture={cancel}
          onKeyDown={disabled ? undefined : key}
        >
          <svg width="38" height="38" viewBox="0 0 38 38" aria-hidden="true">
            <circle cx="19" cy="19" r="14.5" fill="var(--control)" stroke="var(--line)" />
            {!direction && (
              <path
                d="M7 19H31"
                stroke="var(--text-3)"
                strokeOpacity="0.55"
                strokeLinecap="round"
              />
            )}
            <path
              transform={`rotate(${value + offset} 19 19)`}
              d="M19 19V8"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>
    </FieldRow>
  );
}
