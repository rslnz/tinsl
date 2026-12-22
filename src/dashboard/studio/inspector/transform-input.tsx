import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";
import { Button } from "../../ui/button.js";
import { IconLink, IconUnlink } from "../../ui/icons.js";
import { ScrubBar } from "../../ui/scrub-bar.js";
import s from "./transform-input.module.css";

interface Props {
  label: string;
  unit?: string;
  value: number;
  min: number;
  max: number;
  compact?: boolean;
  mixed?: boolean;
  precision?: number;
  update: (value: number, record: boolean) => void;
  reset?: number;
}

interface Drag {
  pointerId: number;
  x: number;
  start: number;
  last: number;
  moved: boolean;
  update: Props["update"];
}

function useDrag({ min, max, update }: Props, value: number) {
  const drag = useRef<Drag | null>(null);
  const input = useRef<HTMLInputElement>(null);
  function start(e: PointerEvent<HTMLDivElement>) {
    if (drag.current || !e.isPrimary || e.button !== 0 || min >= max) return;
    if (e.target === input.current && document.activeElement === input.current) return;
    e.preventDefault();
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      pointerId: e.pointerId,
      x: e.clientX,
      start: value,
      last: value,
      moved: false,
      update,
    };
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId !== e.pointerId) return;
    const state = drag.current;
    const dx = e.clientX - state.x;
    if (!state.moved && Math.abs(dx) < 3) return;
    state.moved = true;
    const next = Math.max(min, Math.min(max, state.start + Math.round(dx * (e.shiftKey ? 10 : 1))));
    if (next === state.last) return;
    state.last = next;
    state.update(next, false);
  }

  function end(e: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId !== e.pointerId) return;
    const state = drag.current;
    drag.current = null;
    if (state.moved) {
      if (e.type === "pointerup") state.update(state.last, true);
      else state.update(state.start, false);
    } else if (e.type === "pointerup") {
      input.current?.focus();
      input.current?.select();
    }
  }

  return {
    input,
    events: {
      onPointerDown: start,
      onPointerMove: move,
      onPointerUp: end,
      onPointerCancel: end,
      onLostPointerCapture: end,
    },
  };
}

export function TransformInput(props: Props) {
  const { label, min, max, unit = "px", update, compact, reset } = props;
  const round = (v: number) => Number((v + 1e-9).toFixed(props.precision ?? 0));
  const value = round(props.value);
  const [draft, setDraft] = useState<string | null>(null);
  const { input, events } = useDrag(props, value);
  const cancel = useRef(false);

  function save() {
    const n = Number(draft?.trim().replace(",", "."));
    const next = Math.max(min, Math.min(max, round(n)));
    if (!cancel.current && draft?.trim() && Number.isFinite(n) && (props.mixed || next !== value))
      update(next, true);
    cancel.current = false;
    setDraft(null);
  }

  function key(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      const step = (e.shiftKey ? 10 : 1) * (e.key === "ArrowUp" ? 1 : -1);
      const next = Math.max(min, Math.min(max, value + step));
      if (next !== value) update(next, true);
      setDraft(null);
      return;
    }

    if (e.key !== "Escape" && e.key !== "Enter") return;
    e.stopPropagation();
    e.preventDefault();
    cancel.current = e.key === "Escape";
    e.currentTarget.blur();
  }

  return (
    <div className={s.field} data-compact={compact} data-disabled={max <= min} {...events}>
      {!compact && <span>{label === "Width" ? "W" : label === "Height" ? "H" : label}</span>}
      <input
        ref={input}
        aria-label={label}
        type="text"
        inputMode="decimal"
        disabled={max <= min}
        placeholder={props.mixed ? "Mixed" : undefined}
        value={draft ?? (props.mixed ? "" : String(value))}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={key}
        onBlur={save}
        onFocus={(e) => e.currentTarget.select()}
        onDoubleClick={
          reset === undefined
            ? undefined
            : (e) => {
                e.preventDefault();
                cancel.current = true;
                e.currentTarget.blur();
                if (value !== reset) update(reset, true);
              }
        }
      />
      <span>{props.mixed && draft === null ? null : unit}</span>
    </div>
  );
}

export function FieldLink({
  linked,
  label,
  unlinkLabel,
  disabled,
  onChange,
}: {
  linked: boolean;
  label: string;
  unlinkLabel: string;
  disabled?: boolean;
  onChange: (linked: boolean) => void;
}) {
  return (
    <Button
      quiet
      iconOnly
      className={s.link}
      aria-label={label}
      title={linked ? unlinkLabel : label}
      aria-pressed={linked}
      disabled={disabled}
      onClick={() => onChange(!linked)}
    >
      {linked ? <IconLink size={15} /> : <IconUnlink size={15} />}
    </Button>
  );
}

export function RotationField({ value, update }: Pick<Props, "value" | "update">) {
  return (
    <ScrubBar
      label="Rotation"
      unit="°"
      value={Math.round(value)}
      min={-180}
      max={180}
      defaultValue={0}
      onChange={(next) => update(next, false)}
      onCommit={(next) => update(next, true)}
    />
  );
}
