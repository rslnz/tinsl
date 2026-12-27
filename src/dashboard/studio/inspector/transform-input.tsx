import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { Button } from "../../ui/button.js";
import { IconLink, IconUnlink } from "../../ui/icons.js";
import { ScrubBar } from "../../ui/scrub-bar.js";
import { useEditDrag } from "../../ui/use-edit-drag.js";
import s from "./transform-input.module.css";

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  update: (value: number, record: boolean) => void;
  resetLocal?: (value: number) => void;
}

interface Drag {
  pointerId: number;
  update: Props["update"];
  x: number;
  start: number;
  last: number;
  moved: boolean;
}

function useDrag({ min, max, update, resetLocal }: Props, value: number) {
  const edit = useEditDrag<Drag>((state) => resetLocal?.(state.start));
  const drag = edit.active;
  const input = useRef<HTMLInputElement>(null);

  function start(e: PointerEvent<HTMLDivElement>) {
    if (drag.current || !e.isPrimary || e.button !== 0 || min >= max) return;
    if (e.target === input.current && document.activeElement === input.current) return;

    e.preventDefault();
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();

    edit.begin(e, {
      update,
      pointerId: e.pointerId,
      x: e.clientX,
      start: value,
      last: value,
      moved: false,
    });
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
    const state = edit.take(e);
    if (!state) return;

    if (!state.moved) {
      input.current?.focus();
      input.current?.select();
    } else if (state.last === state.start) {
      edit.discard?.();
    } else state.update(state.last, true);
  }

  return {
    input,
    events: {
      onPointerDown: start,
      onPointerMove: move,
      onPointerUp: end,
      onPointerCancel: edit.cancel,
      onLostPointerCapture: edit.cancel,
    },
  };
}

export function TransformInput(props: Props) {
  const { label, min, max, update } = props;
  const value = Math.round(props.value + 1e-9);
  const [draft, setDraft] = useState<string | null>(null);
  const { input, events } = useDrag(props, value);
  const cancel = useRef(false);
  const disabled = max <= min;

  useEffect(() => {
    if (disabled) setDraft(null);
  }, [disabled]);

  function save() {
    const n = Number(draft?.trim().replace(",", "."));
    const next = Math.max(min, Math.min(max, Math.round(n + 1e-9)));
    if (!cancel.current && draft?.trim() && Number.isFinite(n) && next !== value)
      update(next, true);
    cancel.current = false;
    setDraft(null);
  }

  function stepValue(e: KeyboardEvent<HTMLInputElement>) {
    e.preventDefault();
    const step = (e.shiftKey ? 10 : 1) * (e.key === "ArrowUp" ? 1 : -1);
    const next = Math.max(min, Math.min(max, value + step));
    if (next !== value) update(next, true);
    setDraft(null);
  }

  function key(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowUp" || e.key === "ArrowDown") return stepValue(e);
    if (e.key !== "Escape" && e.key !== "Enter") return;

    e.stopPropagation();
    e.preventDefault();
    cancel.current = e.key === "Escape";
    e.currentTarget.blur();
  }

  return (
    <div className={s.field} data-disabled={disabled} {...events}>
      <span>{label === "Width" ? "W" : label === "Height" ? "H" : label}</span>
      <input
        ref={input}
        aria-label={label}
        type="text"
        inputMode="decimal"
        disabled={disabled}
        value={draft ?? String(value)}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={key}
        onBlur={save}
        onFocus={(e) => e.currentTarget.select()}
      />
      <span>px</span>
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
