import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import s from "./range-bar.module.css";
import { ScrubValue } from "./scrub-value.js";
import { clamp, sliderKeyTarget } from "./slider-math.js";
import { useEditDrag } from "./use-edit-drag.js";

type Handle = "start" | "end";

interface Props {
  min: number;
  max: number;
  step?: number;
  wrapMod?: number;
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
  onChange: (handle: Handle, value: number, commit: boolean) => void;
  onActiveHandle?: (handle: Handle | null) => void;
}

function snap(value: number, step: number) {
  return Number((Math.round(value / step) * step).toFixed(6));
}

function unwrapInput(raw: string, min: number, max: number, wrapMod?: number): number {
  const n = Number(raw.replace(",", "."));
  if (!Number.isFinite(n) || !wrapMod || n < 0 || n > wrapMod) return n;
  const hi = Math.max(min, max);
  let best = n;
  let bestDist = Infinity;
  for (const candidate of [n, n + wrapMod, n - wrapMod]) {
    const dist = candidate < min ? min - candidate : candidate > hi ? candidate - hi : 0;
    if (dist < bestDist) {
      bestDist = dist;
      best = candidate;
    }
  }

  return best;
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

function rangeBounds(
  handle: Handle,
  start: number,
  end: number,
  startMin: number,
  endMax: number,
  step: number,
) {
  if (handle === "start") {
    return { lo: startMin, hi: Math.max(startMin, end - step), current: start };
  }

  return { lo: Math.min(endMax, start + step), hi: endMax, current: end };
}

function useActiveReport(onActiveHandle?: (handle: Handle | null) => void) {
  const reportedRef = useRef<Handle | null>(null);
  const clearOnUnmount = useEffectEvent(() => {
    if (reportedRef.current !== null) {
      reportedRef.current = null;
      onActiveHandle?.(null);
    }
  });

  useEffect(() => clearOnUnmount, []);

  return (next: Handle | null) => {
    if (reportedRef.current === next) return;
    reportedRef.current = next;
    onActiveHandle?.(next);
  };
}

interface RangeDrag {
  handle: Handle;
  initial: number;
  last: number;
  changed: boolean;
  pointerId: number;
  rect: DOMRect;
  min: number;
  max: number;
  startMin: number;
  endMax: number;
}

function useRangeDrag(props: Props, report: (handle: Handle | null) => void) {
  const { min, max, step = 0.1, start, end, startMin, endMax } = props;
  const { startDisabled = false, endDisabled = false } = props;
  const trackRef = useRef<HTMLDivElement>(null);
  const hoverRectRef = useRef<DOMRect | null>(null);
  const [active, setActive] = useState<Handle | null>(null);
  const [frozen, setFrozen] = useState<{ min: number; max: number } | null>(null);
  function reset() {
    setFrozen(null);
    setActive(null);
    report(null);
  }

  const edit = useEditDrag<RangeDrag>(reset);
  const dragRef = edit.active;

  const viewMin = frozen?.min ?? min;
  const viewMax = frozen?.max ?? max;

  function valueAt(clientX: number, rect?: DOMRect | null, lo = viewMin, hi = viewMax) {
    const box = rect ?? trackRef.current?.getBoundingClientRect();
    if (!box || box.width <= 0) return start;
    return lo + clamp((clientX - box.left) / box.width, 0, 1) * Math.max(hi - lo, step);
  }

  function apply(handle: Handle, raw: number, commit: boolean, loLim = startMin, hiLim = endMax) {
    const { lo, hi, current } = rangeBounds(handle, start, end, loLim, hiLim, step);
    const next = clamp(snap(raw, step), lo, hi);
    if (Math.abs(next - current) < 1e-6) return next;
    props.onChange(handle, next, commit);
    return next;
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || !e.isPrimary || dragRef.current) return;
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const raw = valueAt(e.clientX, rect, min, max);
    const handle = pickHandle(raw, start, end, startDisabled, endDisabled);
    if (!handle) return;

    const initial = handle === "start" ? start : end;
    const next = apply(handle, raw, false, startMin, endMax);
    edit.begin(e, {
      handle,
      initial,
      last: next,
      changed: Math.abs(next - initial) >= 1e-6,
      pointerId: e.pointerId,
      rect,
      min,
      max,
      startMin,
      endMax,
    });
    setFrozen({ min, max });
    setActive(handle);
    report(handle);
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) {
      if (e.pointerType !== "touch")
        report(
          pickHandle(
            valueAt(e.clientX, hoverRectRef.current),
            start,
            end,
            startDisabled,
            endDisabled,
          ),
        );
      return;
    }

    if (e.pointerId !== drag.pointerId) return;
    drag.last = apply(
      drag.handle,
      valueAt(e.clientX, drag.rect, drag.min, drag.max),
      false,
      drag.startMin,
      drag.endMax,
    );
    if (Math.abs(drag.last - drag.initial) >= 1e-6) drag.changed = true;
  }

  function finishDrag(e: PointerEvent<HTMLDivElement>) {
    const drag = edit.take(e);
    if (!drag) return;
    reset();
    if (!drag.changed) return;
    if (Math.abs(drag.last - drag.initial) < 1e-6) edit.discard?.();
    else props.onChange(drag.handle, drag.last, true);
  }

  return {
    trackRef,
    hoverRectRef,
    dragRef,
    active,
    viewMin,
    viewMax,
    apply,
    onPointerDown,
    onPointerMove,
    finishDrag,
    cancel: edit.cancel,
  };
}

export function RangeBar(props: Props) {
  const { min, max, step = 0.1, wrapMod, start, end, startMin, endMax } = props;
  const { startDisabled = false, endDisabled = false, startNote, endNote } = props;
  const { formatStart, formatEnd, onActiveHandle } = props;
  const report = useActiveReport(onActiveHandle);
  const {
    trackRef,
    hoverRectRef,
    dragRef,
    active,
    viewMin,
    viewMax,
    apply,
    onPointerDown,
    onPointerMove,
    finishDrag,
    cancel,
  } = useRangeDrag(props, report);

  const span = Math.max(viewMax - viewMin, step);
  const startPct = clamp(((start - viewMin) / span) * 100, 0, 100);
  const endPct = clamp(((end - viewMin) / span) * 100, startPct, 100);

  const edges = [
    {
      handle: "start" as const,
      title: "Start",
      note: startNote,
      pct: startPct,
      display: formatStart(start),
      disabled: startDisabled,
      range: rangeBounds("start", start, end, startMin, endMax, step),
    },
    {
      handle: "end" as const,
      title: "End",
      note: endNote,
      pct: endPct,
      display: formatEnd(end),
      disabled: endDisabled,
      range: rangeBounds("end", start, end, startMin, endMax, step),
    },
  ];

  function onThumbKey(handle: Handle, current: number, e: KeyboardEvent<HTMLSpanElement>) {
    const next = sliderKeyTarget(e.key, current, min, max, step, e.shiftKey);
    if (next === undefined) return;
    e.preventDefault();
    apply(handle, next, true);
  }

  return (
    <div className={s.wrap} onPointerLeave={() => !dragRef.current && report(null)}>
      <div className={s.heading}>
        {edges.map(({ handle, title, note, display, disabled, range }) => (
          <div
            key={handle}
            className={s.edge}
            data-align={handle}
            onPointerEnter={(e) => {
              if (!disabled && !dragRef.current && e.pointerType !== "touch") report(handle);
            }}
          >
            <div className={s.edgeHead}>{note ?? <span>{title}</span>}</div>
            <ScrubValue
              label={`Segment ${handle}`}
              value={range.current}
              display={display}
              min={range.lo}
              max={Math.max(range.lo, range.hi)}
              disabled={disabled}
              parse={wrapMod ? (raw) => unwrapInput(raw, range.lo, range.hi, wrapMod) : undefined}
              commit={(v) => apply(handle, v, true)}
            />
          </div>
        ))}
      </div>

      <div
        ref={trackRef}
        className={s.track}
        onPointerEnter={() => {
          hoverRectRef.current = trackRef.current?.getBoundingClientRect() ?? null;
        }}
        onPointerLeave={() => {
          hoverRectRef.current = null;
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
      >
        <div
          className={s.fill}
          style={{ left: `${startPct}%`, width: `${Math.max(0, endPct - startPct)}%` }}
        />
        {edges.map(({ handle, pct, display, disabled, range }) => (
          <span
            key={handle}
            className={s.thumb}
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label={`Segment ${handle}`}
            aria-valuemin={range.lo}
            aria-valuemax={range.hi}
            aria-valuenow={range.current}
            aria-valuetext={display}
            data-active={active === handle}
            data-disabled={disabled}
            style={{ left: `${pct}%` }}
            onFocus={() => !disabled && report(handle)}
            onBlur={() => !dragRef.current && report(null)}
            onKeyDown={(e) => !disabled && onThumbKey(handle, range.current, e)}
          />
        ))}
      </div>
    </div>
  );
}
