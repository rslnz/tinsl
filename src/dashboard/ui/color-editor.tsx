import { useState } from "react";
import type { ColorOrderMode, ColorPreset } from "../../shared/index.js";
import buttonStyles from "./button.module.css";
import styles from "./color-editor.module.css";
import fieldRowStyles from "./field-row.module.css";
import formStyles from "./form.module.css";
import { IconButton } from "./icon-button.js";
import {
  ICON_SIZE,
  IconChevronDown,
  IconDice,
  IconPlus,
  IconTemplates,
  IconTrash,
} from "./icons.js";
import { OrderToggle } from "./order-toggle.js";
import { Popover, popoverStyles } from "./popover.js";
import reorderStyles from "./reorder.module.css";
import sectionStyles from "./section-header.module.css";

export interface ColorEditorProps {
  colors: readonly string[];
  colorMode?: ColorOrderMode;
  presets: readonly ColorPreset[];
  maxColors?: number;
  showOrderToggle?: boolean;
  onChangeColors: (colors: string[]) => void;
  onChangeMode?: (mode: ColorOrderMode) => void;
}

function hslToHex(h: number, s: number, l: number): string {
  const sn = s / 100;
  const ln = l / 100;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = ln - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * c)
      .toString(16)
      .padStart(2, "0");
  };

  return `#${f(0)}${f(8)}${f(4)}`;
}

function randomHarmoniousPalette(): string[] {
  const baseHue = Math.floor(Math.random() * 360);
  const count = 3 + Math.floor(Math.random() * 2);
  const step = 30 + Math.floor(Math.random() * 45);
  return Array.from({ length: count }, (_, i) => {
    const h = (baseHue + i * step) % 360;
    const s = 65 + Math.floor(Math.random() * 25);
    const l = 58 + Math.floor(Math.random() * 18);
    return hslToHex(h, s, l);
  });
}

function normalizeHex(input: string): string | null {
  const clean = input.trim();
  if (/^#[0-9a-f]{6}$/i.test(clean)) return clean.toLowerCase();
  if (/^[0-9a-f]{6}$/i.test(clean)) return `#${clean.toLowerCase()}`;
  return null;
}

function swatchClassName(canReorder: boolean, isSelected: boolean): string {
  return [
    styles.swatch,
    canReorder ? styles.swatchDraggable : "",
    isSelected ? styles.swatchSelected : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function ColorTemplates({
  presets,
  onPick,
}: {
  presets: readonly ColorPreset[];
  onPick: (colors: string[]) => void;
}) {
  return (
    <Popover
      trigger={
        <>
          <IconTemplates size={ICON_SIZE.sm} />
          <span>Templates</span>
          <IconChevronDown size={ICON_SIZE.xs} />
        </>
      }
    >
      {(close) => (
        <>
          {presets.map(([name, cols]) => (
            <button
              key={name}
              type="button"
              className={popoverStyles.item}
              onClick={() => {
                onPick([...cols]);
                close();
              }}
            >
              <span>{name}</span>
              <span className={styles.presetDots}>
                {cols.slice(0, 5).map((c) => (
                  <span key={c} className={styles.presetDot} style={{ background: c }} />
                ))}
              </span>
            </button>
          ))}
          <button
            type="button"
            className={popoverStyles.item}
            onClick={() => {
              onPick(randomHarmoniousPalette());
              close();
            }}
          >
            <span>Randomize</span>
            <IconDice size={ICON_SIZE.sm} />
          </button>
        </>
      )}
    </Popover>
  );
}

function colorSwatches(safeColors: readonly string[]) {
  const seen = new Map<string, number>();
  return safeColors.map((hex, idx) => {
    const count = seen.get(hex) ?? 0;
    seen.set(hex, count + 1);
    return { hex, idx, key: `${hex}#${count}` };
  });
}

export function ColorEditor({
  colors,
  colorMode = "seq",
  presets,
  maxColors = Number.POSITIVE_INFINITY,
  showOrderToggle = true,
  onChangeColors,
  onChangeMode,
}: ColorEditorProps) {
  const safeColors = colors.length > 0 ? colors : ["#ffd28c"];
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dropHint, setDropHint] = useState<{ idx: number; pos: "before" | "after" } | null>(null);
  const activeIdx = selectedIdx !== null && selectedIdx < safeColors.length ? selectedIdx : null;
  const activeColor = activeIdx !== null ? (safeColors[activeIdx] ?? "#ffd28c") : null;

  const clearSwatchDrag = () => {
    setDragIdx(null);
    setDropHint(null);
  };

  const reorderColor = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx) return;
    const next = [...safeColors];
    const [moved] = next.splice(fromIdx, 1);
    if (!moved) return;
    next.splice(toIdx, 0, moved);
    onChangeColors(next);
    if (activeIdx === fromIdx) setSelectedIdx(toIdx);
  };

  const updateColorAt = (idx: number, hex: string) => {
    const next = [...safeColors];
    next[idx] = hex;
    onChangeColors(next);
  };

  const addColor = () => {
    if (safeColors.length >= maxColors) return;
    const hue = (safeColors.length * 67 + 25) % 360;
    const next = [...safeColors, hslToHex(hue, 78, 66)];
    onChangeColors(next);
    setSelectedIdx(next.length - 1);
  };

  const removeColorAt = (idx: number) => {
    if (safeColors.length <= 1) return;
    const next = safeColors.filter((_, i) => i !== idx);
    onChangeColors(next);
    setSelectedIdx(null);
  };

  const swatchEntries = colorSwatches(safeColors);

  return (
    <div className={sectionStyles.stack}>
      <div className={sectionStyles.row}>
        <span className={sectionStyles.label}>Colors</span>
        <div className={sectionStyles.actions}>
          {showOrderToggle && onChangeMode && safeColors.length > 1 ? (
            <OrderToggle value={colorMode} label="Color order" onChange={onChangeMode} />
          ) : null}
          <ColorTemplates
            presets={presets}
            onPick={(next) => {
              onChangeColors(next);
              setSelectedIdx(null);
            }}
          />
        </div>
      </div>

      <ul className={styles.swatches}>
        {swatchEntries.map(({ hex, idx, key }) => {
          const canReorder = safeColors.length > 1 && colorMode === "seq";
          const dropPos = dropHint?.idx === idx ? dropHint.pos : null;
          const swatchCls = swatchClassName(canReorder, activeIdx === idx);
          return (
            <li
              key={key}
              className={`${styles.swatchSlot} ${reorderStyles.target} ${reorderStyles.inline}`}
              data-drop={dropPos ?? undefined}
              onDragOver={(e) => {
                if (!canReorder || dragIdx === null) return;
                e.preventDefault();
                if (dragIdx === idx) {
                  setDropHint(null);
                  return;
                }

                setDropHint({ idx, pos: dragIdx < idx ? "after" : "before" });
              }}
              onDrop={(e) => {
                if (!canReorder) return;
                e.preventDefault();
                if (dragIdx !== null) reorderColor(dragIdx, idx);
                clearSwatchDrag();
              }}
            >
              {canReorder && idx > 0 ? (
                <span className={styles.seqArrow} aria-hidden="true">
                  ›
                </span>
              ) : null}
              <button
                type="button"
                draggable={canReorder}
                className={`${swatchCls} ${reorderStyles.target}`}
                data-dragging={dragIdx === idx || undefined}
                style={{ background: hex }}
                title={canReorder ? `Edit ${hex} · drag to reorder` : `Edit ${hex}`}
                aria-label={`Color ${idx + 1}: ${hex}`}
                aria-pressed={activeIdx === idx}
                onDragStart={(e) => {
                  if (!canReorder) return;
                  e.dataTransfer.effectAllowed = "move";
                  setDragIdx(idx);
                }}
                onDragEnd={clearSwatchDrag}
                onClick={() => setSelectedIdx((prev) => (prev === idx ? null : idx))}
              />
            </li>
          );
        })}
        {safeColors.length < maxColors ? (
          <li className={styles.swatchSlot}>
            <IconButton quiet className={buttonStyles.compact} title="Add color" onClick={addColor}>
              <IconPlus size={ICON_SIZE.xs} />
            </IconButton>
          </li>
        ) : null}
      </ul>

      {activeIdx !== null && activeColor !== null ? (
        <div className={styles.editBar}>
          <input
            type="color"
            className={fieldRowStyles.colorInput}
            value={activeColor}
            aria-label="Pick color"
            onChange={(e) => updateColorAt(activeIdx, e.target.value)}
          />
          <input
            type="text"
            className={`${formStyles.field} ${styles.hexInput}`}
            value={activeColor}
            aria-label="Hex color"
            name="hex-color"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => {
              const valid = normalizeHex(e.target.value);
              if (valid) updateColorAt(activeIdx, valid);
            }}
          />
          <IconButton
            title="Remove color"
            quiet
            danger
            disabled={safeColors.length <= 1}
            onClick={() => removeColorAt(activeIdx)}
          >
            <IconTrash size={ICON_SIZE.sm} />
          </IconButton>
        </div>
      ) : null}
    </div>
  );
}
