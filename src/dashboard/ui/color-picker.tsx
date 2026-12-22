import { useEffect, useRef, useState } from "react";
import styles from "./color-editor.module.css";
import { ColorPlane, fromHex, type Hsv, toHex } from "./color-plane.js";
import { IconButton } from "./icon-button.js";
import { ICON_SIZE, IconTrash } from "./icons.js";

const DEFAULT_SHADES = [
  ["Red", "#ff3333"],
  ["Orange", "#ff8000"],
  ["Gold", "#ffbf00"],
  ["Green", "#22c55e"],
  ["Turquoise", "#22cbbf"],
  ["Blue", "#287eff"],
  ["Violet", "#9955ed"],
  ["Pink", "#ed5298"],
] as const;

export interface ColorPickerProps {
  current?: string;
  shades?: readonly (readonly [name: string, color: string])[];
  onPick: (color: string, record?: boolean) => void;
  onPresetPicked: () => void;
  onRemove?: () => void;
  canRemove?: boolean;
}

export function ColorPicker({
  current,
  shades = DEFAULT_SHADES,
  onPick,
  onPresetPicked,
  onRemove,
  canRemove,
}: ColorPickerProps) {
  const [draft, setDraft] = useState(current ?? "#ffd28c");
  const [hsv, setHsv] = useState(() => fromHex(current ?? "#ffd28c"));
  const lastPicked = useRef<string | undefined>(current);

  useEffect(() => {
    if (!current || current.toLowerCase() === lastPicked.current?.toLowerCase()) return;
    lastPicked.current = current;
    setDraft(current);
    setHsv((prev) => fromHex(current, prev.h));
  }, [current]);

  function mix(next: Hsv, record = true) {
    setHsv(next);

    const hex = toHex(next);
    lastPicked.current = hex;
    setDraft(hex);
    onPick(hex, record);
  }

  function commitHex() {
    const digits = draft.trim().replace(/^#/, "");

    if (!/^[0-9a-f]{6}$/i.test(digits)) {
      setDraft(toHex(hsv));
      return;
    }

    const hex = `#${digits.toLowerCase()}`;
    setDraft(hex);
    lastPicked.current = hex;
    setHsv(fromHex(hex, hsv.h));

    if (hex !== current) onPick(hex);
  }

  return (
    <div className={styles.colorPopup}>
      <div className={styles.editBar}>
        <span className={styles.currentColor} style={{ backgroundColor: toHex(hsv) }} />
        <input
          type="text"
          aria-label="Hex color"
          autoComplete="off"
          spellCheck={false}
          className={styles.hexInput}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitHex}
          aria-invalid={!!draft && !/^#?[0-9A-Fa-f]{6}$/.test(draft.trim())}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape") {
              e.stopPropagation();
              e.preventDefault();
              setDraft(toHex(hsv));
              return;
            }

            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
        {onRemove && (
          <IconButton quiet title="Remove color" disabled={!canRemove} onClick={onRemove}>
            <IconTrash size={ICON_SIZE.sm} />
          </IconButton>
        )}
      </div>

      <div className={styles.shadeGrid}>
        {shades.map(([name, color]) => (
          <button
            type="button"
            key={color}
            className={styles.swatch}
            title={name}
            aria-label={name}
            aria-pressed={color === current?.toLowerCase()}
            style={{ background: color }}
            onClick={() => {
              onPick(color);
              onPresetPicked();
            }}
          />
        ))}
      </div>

      <ColorPlane color={hsv} change={mix} />
    </div>
  );
}
