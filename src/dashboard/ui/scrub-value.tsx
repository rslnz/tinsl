import { type MouseEvent, useEffect, useRef, useState } from "react";
import { parseDuration } from "./log-scale.js";
import styles from "./scrub-bar.module.css";

function splitDisplay(display: string, durationScale?: boolean) {
  if (durationScale) return { prefix: "", text: display, unit: "" };

  const match = /^([^\d-]*)(-?\d+(?:\.\d+)?)\s*(.*)$/.exec(display.trim());
  if (!match) return { prefix: "", text: display, unit: "" };

  return {
    prefix: match[1] ?? "",
    text: match[2] ?? display,
    unit: match[3] ?? "",
  };
}

interface Props {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  disabled: boolean;
  durationScale?: boolean;
  parse?: (raw: string) => number;
  commit: (value: number) => void;
}

function useInputSelection() {
  const selectOnMouseUp = useRef(false);
  const selectRaf = useRef(0);

  const cancel = () => {
    window.cancelAnimationFrame(selectRaf.current);
    selectRaf.current = 0;
    selectOnMouseUp.current = false;
  };

  useEffect(() => () => window.cancelAnimationFrame(selectRaf.current), []);

  return {
    cancel,
    select(target: HTMLInputElement, defer: boolean) {
      if (!defer) return target.select();
      window.cancelAnimationFrame(selectRaf.current);
      selectRaf.current = window.requestAnimationFrame(() => {
        selectRaf.current = 0;
        if (document.activeElement === target) target.select();
      });
    },
    down(event: MouseEvent<HTMLInputElement>) {
      selectOnMouseUp.current =
        event.button === 0 && document.activeElement !== event.currentTarget;
    },
    up(event: MouseEvent<HTMLInputElement>) {
      if (!selectOnMouseUp.current) return;
      selectOnMouseUp.current = false;
      event.preventDefault();
    },
  };
}

function useValueDraft({
  value,
  display,
  min,
  max,
  durationScale,
  disabled,
  parse,
  commit,
}: Props) {
  const sourceKey = `${value}|${display}`;
  const [draftState, setDraftState] = useState<{
    text: string;
    key: string;
    dirty: boolean;
  } | null>(null);
  const finished = useRef(false);

  const activeDraft =
    disabled || !draftState || (!draftState.dirty && draftState.key !== sourceKey)
      ? null
      : draftState;
  const draft = activeDraft?.text ?? null;

  function finish(save: boolean) {
    if (draft === null || finished.current) return;
    finished.current = true;

    const raw = draft.trim();
    const number = durationScale
      ? parseDuration(raw)
      : parse
        ? parse(raw)
        : Number(raw.replace(",", "."));

    if (save && activeDraft?.dirty && raw && Number.isFinite(number)) {
      const hi = Math.max(min, max);
      commit(Math.min(hi, Math.max(min, number)));
    }

    setDraftState(null);
  }

  function begin(text: string) {
    finished.current = false;
    const next =
      durationScale && value >= 60 && value % 60
        ? `${Math.floor(value / 60)}m ${value % 60}s`
        : text;
    setDraftState({ text: next, key: sourceKey, dirty: false });
    return next;
  }

  return {
    draft,
    begin,
    finish,
    change: (text: string) => setDraftState({ text, key: sourceKey, dirty: true }),
  };
}

export function ScrubValue(props: Props) {
  const { label, display, durationScale, disabled } = props;
  const { draft, begin, finish, change } = useValueDraft(props);
  const selection = useInputSelection();
  const { prefix, text, unit } = splitDisplay(display, durationScale);

  if (disabled) {
    return (
      <span className={styles.valInline} data-disabled="true">
        {prefix && <span className={styles.valUnit}>{prefix}</span>}
        <span className={styles.valText}>{text}</span>
        {unit && <span className={styles.valUnit}>{unit}</span>}
      </span>
    );
  }

  const shown = draft ?? text;

  return (
    <label className={styles.valInline}>
      {prefix && <span className={styles.valUnit}>{prefix}</span>}
      <span className={styles.valSizer}>
        <span className={styles.valGhost} aria-hidden="true">
          {shown || "0"}
        </span>
        <input
          type="text"
          size={1}
          inputMode={durationScale ? "text" : "decimal"}
          aria-label={`Set ${label} value`}
          className={styles.valInput}
          value={shown}
          onMouseDown={selection.down}
          onMouseUp={selection.up}
          onFocus={(event) => selection.select(event.currentTarget, begin(text) !== shown)}
          onChange={(event) => change(event.target.value)}
          onBlur={() => {
            selection.cancel();
            finish(true);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key !== "Enter" && event.key !== "Escape") return;

            event.preventDefault();
            event.stopPropagation();
            finish(event.key === "Enter");
            event.currentTarget.blur();
          }}
        />
      </span>
      {unit && <span className={styles.valUnit}>{unit}</span>}
    </label>
  );
}
