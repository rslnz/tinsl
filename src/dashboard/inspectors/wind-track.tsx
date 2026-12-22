import { type KeyboardEvent, type PointerEvent, useRef } from "react";
import styles from "./wind-controls.module.css";

type Limits = { lower: number; upper: number };
type Edge = "left" | "right";
interface Drag {
  start: Limits;
  pointer: number;
  edge?: Edge;
  last?: Limits;
}

function move(floor: number, ceiling: number, pair: Limits, edge: Edge, x: number) {
  return edge === "left"
    ? { ...pair, lower: Math.max(floor, Math.min(x, pair.upper)) }
    : { ...pair, upper: Math.min(ceiling, Math.max(x, pair.lower)) };
}

interface TrackProps extends Limits {
  min: number;
  max: number;
  labels: [string, string];
  unit: string;
  zones?: boolean;
  onUpdate: (range: Limits, record: boolean) => void;
}
export function WindTrack(props: TrackProps) {
  const { lower, upper, min: floor, max: ceiling, zones, onUpdate } = props;

  const start = { lower, upper };
  const span = ceiling - floor;
  function position(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(
      0,
      Math.min(1, (e.clientX - box.left - 5) / Math.max(1, box.width - 10)),
    );
    return floor + Math.round(span * ratio);
  }

  const drag = useRef<Drag | null>(null);
  const left = useRef<HTMLDivElement>(null),
    right = useRef<HTMLDivElement>(null);
  function change(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointer) return;
    const x = position(e);
    // A shared handle separates in the direction of the first movement.
    if (!d.edge && x === d.start.lower) return;
    if (!d.edge) {
      d.edge = x < d.start.lower ? "left" : "right";
    }

    const next = move(floor, ceiling, d.start, d.edge, x);
    const prev = d.last ?? d.start;
    if (next.lower === prev.lower && next.upper === prev.upper) return;
    d.last = next;
    ({ left, right })[d.edge].current?.focus({ preventScroll: true });
    onUpdate(next, false);
  }

  function begin(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || drag.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const x = position(e);
    const shared = lower === upper && Math.abs(x - lower) < span * 0.04;
    const edge = shared ? undefined : x <= (lower + upper) / 2 ? "left" : "right";
    drag.current = { pointer: e.pointerId, start, edge };
    if (edge) change(e);
  }

  function finish(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    drag.current = null;
    if (!d.last) return;
    const cancel =
      e.type === "pointercancel" ||
      (d.last.lower === d.start.lower && d.last.upper === d.start.upper);
    onUpdate(cancel ? d.start : d.last, !cancel);
  }

  const handle = (edge: Edge) => renderHandle(edge, props, edge === "left" ? left : right);
  return (
    <div
      className={styles.track}
      onPointerDown={begin}
      onPointerMove={change}
      onPointerUp={finish}
      onPointerCancel={finish}
      onLostPointerCapture={finish}
    >
      <div className={zones ? styles.bar : styles.rangeBar}>
        <span style={{ width: `${(100 * (lower - floor)) / span}%` }} />
        <span style={{ width: `${(100 * (upper - lower)) / span}%` }} />
        <span style={{ width: `${(100 * (ceiling - upper)) / span}%` }} />
        {handle("left")}
        {handle("right")}
      </div>
    </div>
  );
}

function renderHandle(
  edge: Edge,
  { lower, upper, min: floor, max: ceiling, labels, unit, zones, onUpdate }: TrackProps,
  ref: React.RefObject<HTMLDivElement | null>,
) {
  const span = ceiling - floor;
  const start = { lower, upper };
  const first = edge === "left";
  const x = first ? lower : upper;
  const min = first ? floor : lower,
    max = first ? upper : ceiling;
  function keyDown(e: KeyboardEvent) {
    const step = e.shiftKey ? 10 : 1;
    const keys: Record<string, number> = {
      ArrowLeft: x - step,
      ArrowDown: x - step,
      ArrowRight: x + step,
      ArrowUp: x + step,
      Home: min,
      End: max,
    };
    const target = keys[e.key];
    if (target === undefined) return;
    e.preventDefault();
    const next = move(floor, ceiling, start, edge, target);
    if (next.lower !== lower || next.upper !== upper) onUpdate(next, true);
  }

  return (
    <div
      role="slider"
      ref={ref}
      tabIndex={0}
      className={styles.handle}
      style={{ left: `${(100 * (x - floor)) / span}%` }}
      aria-label={labels[first ? 0 : 1]}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={x}
      aria-valuetext={
        zones
          ? first
            ? `Calm ${lower}%, light ${upper - lower}%`
            : `Light ${upper - lower}%, strong ${100 - upper}%`
          : `${x}${unit}`
      }
      onKeyDown={keyDown}
    />
  );
}
