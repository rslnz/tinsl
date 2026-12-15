import { type KeyboardEvent, type PointerEvent, type ReactNode, useRef, useState } from "react";
import s from "./range-bar.module.css";

interface Props {
  min: number;
  max: number;
  step?: number;
  start: number;
  end: number;
  startMin: number;
  endMax: number;
  startDisabled?: boolean;
  endDisabled?: boolean;
  startNote?: ReactNode;
  endNote?: ReactNode;
  formatStart: (value: number) => string;
  formatEnd: (value: number) => string;
  onChangeStart: (value: number) => void;
  onCommitStart?: (value: number) => void;
  onChangeEnd: (value: number) => void;
  onCommitEnd?: (value: number) => void;
  onActiveHandle?: (handle: "start" | "end" | null) => void;
}

type Handle = "start" | "end";

function snap(value: number, step: number) {
  return Math.round(value / step) * step;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function pickHandle(
  value: number,
  start: number,
  end: number,
  startDisabled: boolean,
  endDisabled: boolean,
): Handle | null {
  if (startDisabled && endDisabled) return null;
  if (startDisabled) return "end";
  if (endDisabled) return "start";

  const ds = Math.abs(value - start);
  const de = Math.abs(value - end);
  if (Math.abs(ds - de) < 1e-6) return value <= (start + end) / 2 ? "start" : "end";
  return ds < de ? "start" : "end";
}

export function RangeBar({
  min,
  max,
  step = 0.1,
  start,
  end,
  startMin,
  endMax,
  startDisabled = false,
  endDisabled = false,
  startNote,
  endNote,
  formatStart,
  formatEnd,
  onChangeStart,
  onCommitStart,
  onChangeEnd,
  onCommitEnd,
  onActiveHandle,
}: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ handle: Handle; last: number } | null>(null);
  const reportedRef = useRef<Handle | null>(null);
  const [active, setActive] = useState<Handle | null>(null);

  function report(next: Handle | null) {
    if (reportedRef.current === next) return;
    reportedRef.current = next;
    onActiveHandle?.(next);
  }

  const span = Math.max(max - min, step);
  const startPct = clamp(((start - min) / span) * 100, 0, 100);
  const endPct = clamp(((end - min) / span) * 100, startPct, 100);

  function valueAt(clientX: number) {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return start;
    const t = clamp((clientX - rect.left) / rect.width, 0, 1);
    return min + t * span;
  }

  function apply(handle: Handle, raw: number, commit: boolean) {
    const snapped = snap(raw, step);
    if (handle === "start") {
      const next = clamp(snapped, startMin, end - step);
      if (commit) (onCommitStart ?? onChangeStart)(next);
      else onChangeStart(next);
      return next;
    }

    const next = clamp(snapped, start + step, endMax);
    if (commit) (onCommitEnd ?? onChangeEnd)(next);
    else onChangeEnd(next);
    return next;
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    const raw = valueAt(e.clientX);
    const handle = pickHandle(raw, start, end, startDisabled, endDisabled);
    if (!handle) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    const next = apply(handle, raw, false);
    dragRef.current = { handle, last: next };
    setActive(handle);
    report(handle);
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) {
      if (e.pointerType !== "touch") {
        report(pickHandle(valueAt(e.clientX), start, end, startDisabled, endDisabled));
      }

      return;
    }

    drag.last = apply(drag.handle, valueAt(e.clientX), false);
  }

  function finishDrag() {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    setActive(null);
    report(null);
    apply(drag.handle, drag.last, true);
  }

  function onThumbKey(handle: Handle, e: KeyboardEvent<HTMLSpanElement>) {
    const current = handle === "start" ? start : end;
    const mult = e.shiftKey ? step * 10 : step;
    let next: number;

    if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = current - mult;
    else if (e.key === "ArrowRight" || e.key === "ArrowUp") next = current + mult;
    else if (e.key === "Home") next = min;
    else if (e.key === "End") next = max;
    else return;

    e.preventDefault();
    apply(handle, next, true);
  }

  return (
    <div
      className={s.wrap}
      onPointerLeave={() => {
        if (!dragRef.current) report(null);
      }}
    >
      <div className={s.heading}>
        <span
          className={s.edge}
          onPointerEnter={(e) => {
            if (!startDisabled && !dragRef.current && e.pointerType !== "touch") report("start");
          }}
        >
          <span>Start</span>
          {startNote}
        </span>
        <span
          className={s.edge}
          onPointerEnter={(e) => {
            if (!endDisabled && !dragRef.current && e.pointerType !== "touch") report("end");
          }}
        >
          {endNote}
          <span>End</span>
        </span>
      </div>

      <div
        ref={trackRef}
        className={s.track}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onLostPointerCapture={finishDrag}
      >
        <div
          className={s.fill}
          style={{ left: `${startPct}%`, width: `${Math.max(0, endPct - startPct)}%` }}
        />
        <span
          className={s.thumb}
          role="slider"
          tabIndex={startDisabled ? -1 : 0}
          aria-label="Segment start"
          aria-valuemin={startMin}
          aria-valuemax={end - step}
          aria-valuenow={start}
          aria-valuetext={formatStart(start)}
          data-active={active === "start"}
          data-disabled={startDisabled}
          style={{ left: `${startPct}%` }}
          onFocus={() => !startDisabled && report("start")}
          onBlur={() => !dragRef.current && report(null)}
          onKeyDown={(e) => !startDisabled && onThumbKey("start", e)}
        />
        <span
          className={s.thumb}
          role="slider"
          tabIndex={endDisabled ? -1 : 0}
          aria-label="Segment end"
          aria-valuemin={start + step}
          aria-valuemax={endMax}
          aria-valuenow={end}
          aria-valuetext={formatEnd(end)}
          data-active={active === "end"}
          data-disabled={endDisabled}
          style={{ left: `${endPct}%` }}
          onFocus={() => !endDisabled && report("end")}
          onBlur={() => !dragRef.current && report(null)}
          onKeyDown={(e) => !endDisabled && onThumbKey("end", e)}
        />
      </div>

      <div className={s.values}>
        <span className={s.val}>{formatStart(start)}</span>
        <span className={s.val}>{formatEnd(end)}</span>
      </div>
    </div>
  );
}
