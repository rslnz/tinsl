import type { EditorWidget } from "@tinsl/shared";
import { type Dispatch, useId, useState } from "react";
import styles from "./canvas-settings.module.css";
import type { EditorAction } from "./state/editor-store.js";
import formStyles from "./ui/form.module.css";
import headerStyles from "./ui/section-header.module.css";
import { Switch } from "./ui/switch.js";

const MAX_DIM = 3840;

interface DimensionProps {
  label: string;
  value: number;
  min: number;
  onChange: (value: number) => void;
}

function Dimension({ label, value, min, onChange }: DimensionProps) {
  const [draft, setDraft] = useState<string>();

  function commit() {
    setDraft(undefined);
    if (!draft?.trim()) return;

    const parsed = Number(draft);
    if (!Number.isFinite(parsed)) return;

    const next = Math.max(min, Math.min(MAX_DIM, Math.round(parsed)));
    if (next !== value) onChange(next);
  }

  return (
    <label className={formStyles.label}>
      <span>{label}</span>
      <input
        className={formStyles.field}
        inputMode="numeric"
        autoComplete="off"
        value={draft ?? value}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape" && draft !== undefined) {
            event.stopPropagation();
            setDraft(undefined);
          }
        }}
      />
    </label>
  );
}

interface CanvasSettingsProps {
  widget: EditorWidget;
  width: number;
  height: number;
  dispatch: Dispatch<EditorAction>;
}

export function CanvasSettings({ widget, width, height, dispatch }: CanvasSettingsProps) {
  const headingId = useId();
  const overflowId = useId();
  const { size } = widget;

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h2 className={headerStyles.title} id={headingId}>
        Canvas
      </h2>
      <div className={styles.dimensions}>
        <Dimension
          label="Width"
          value={size.w}
          min={100}
          onChange={(w) => dispatch({ type: "setSize", size: { ...size, w } })}
        />
        <Dimension
          label="Height"
          value={size.h}
          min={80}
          onChange={(h) => dispatch({ type: "setSize", size: { ...size, h } })}
        />
      </div>
      {widget.config.type === "decor" && (
        <div className={headerStyles.row}>
          <label
            htmlFor={overflowId}
            title="Expand the OBS source when the decoration extends past the canvas"
          >
            Allow edge overflow
          </label>
          <Switch
            id={overflowId}
            label="Allow edge overflow"
            checked={widget.allowOverflow}
            onChange={(allowOverflow) => dispatch({ type: "setAllowOverflow", allowOverflow })}
          />
        </div>
      )}
      {(width !== size.w || height !== size.h) && (
        <p className={styles.obsSize}>
          OBS size · {width} × {height}
        </p>
      )}
    </section>
  );
}
