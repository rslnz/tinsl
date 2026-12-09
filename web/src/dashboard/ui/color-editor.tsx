import type { ColorOrderMode, ColorPreset } from "@tinsl/shared";
import { type DragEvent, Fragment, useState } from "react";
import styles from "./color-editor.module.css";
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

function swatchClassName(
  canReorder: boolean,
  isSelected: boolean,
  isDragging: boolean,
  dropPos: "before" | "after" | null,
): string {
  return [
    styles.swatch,
    canReorder ? styles.swatchDraggable : "",
    isSelected ? styles.swatchSelected : "",
    isDragging ? styles.swatchDragging : "",
    dropPos === "before" ? styles.swatchDropBefore : "",
    dropPos === "after" ? styles.swatchDropAfter : "",
  ]
    .filter(Boolean)
    .join(" ");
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

  const resolveSwatchPos = (e: DragEvent<HTMLButtonElement>): "before" | "after" => {
    const rect = e.currentTarget.getBoundingClientRect();
    return e.clientX < rect.left + rect.width / 2 ? "before" : "after";
  };

  const clearSwatchDrag = () => {
    setDragIdx(null);
    setDropHint(null);
  };

  const reorderColor = (fromIdx: number, toIdx: number, pos: "before" | "after") => {
    if (fromIdx === toIdx) return;
    const next = [...safeColors];
    const [moved] = next.splice(fromIdx, 1);
    if (!moved) return;
    const adjTo = fromIdx < toIdx ? toIdx - 1 : toIdx;
    const insertAt = pos === "after" ? adjTo + 1 : adjTo;
    next.splice(insertAt, 0, moved);
    onChangeColors(next);
    if (activeIdx === fromIdx) setSelectedIdx(insertAt);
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

  const swatchEntries = (() => {
    const seen = new Map<string, number>();
    return safeColors.map((hex, idx) => {
      const count = seen.get(hex) ?? 0;
      seen.set(hex, count + 1);
      return { hex, idx, key: `${hex}#${count}` };
    });
  })();

  return (
    <div className={styles.wrap}>
      <div className={styles.headRow}>
        <span className={styles.headLabel}>Colors</span>
        <div className={styles.headActions}>
          {showOrderToggle && onChangeMode && safeColors.length > 1 ? (
            <OrderToggle value={colorMode} label="Color order" onChange={onChangeMode} />
          ) : null}
          <Popover
            trigger={
              <span className={styles.templateTrigger}>
                <IconTemplates size={ICON_SIZE.xs} />
                <span>Templates</span>
                <IconChevronDown size={ICON_SIZE.xs} />
              </span>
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
                      onChangeColors([...cols]);
                      setSelectedIdx(null);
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
                    onChangeColors(randomHarmoniousPalette());
                    setSelectedIdx(null);
                    close();
                  }}
                >
                  <span>Randomize</span>
                  <IconDice size={ICON_SIZE.sm} />
                </button>
              </>
            )}
          </Popover>
        </div>
      </div>

      <div className={styles.swatches}>
        {swatchEntries.map(({ hex, idx, key }) => {
          const canReorder = safeColors.length > 1 && colorMode === "seq";
          const dropPos = dropHint?.idx === idx ? dropHint.pos : null;
          const swatchCls = swatchClassName(
            canReorder,
            activeIdx === idx,
            dragIdx === idx,
            dropPos,
          );
          return (
            <Fragment key={key}>
              {canReorder && idx > 0 ? (
                <span className={styles.seqArrow} aria-hidden="true">
                  ›
                </span>
              ) : null}
              <button
                type="button"
                draggable={canReorder}
                className={swatchCls}
                style={{ background: hex }}
                title={canReorder ? `Edit ${hex} · drag to reorder` : `Edit ${hex}`}
                aria-label={`Color ${idx + 1}: ${hex}`}
                aria-pressed={activeIdx === idx}
                onDragStart={(e) => {
                  if (!canReorder) return;
                  e.dataTransfer.effectAllowed = "move";
                  setDragIdx(idx);
                }}
                onDragOver={(e) => {
                  if (!canReorder) return;
                  e.preventDefault();
                  if (dragIdx !== null && dragIdx !== idx) {
                    setDropHint({ idx, pos: resolveSwatchPos(e) });
                  }
                }}
                onDragEnd={clearSwatchDrag}
                onDrop={(e) => {
                  if (!canReorder) return;
                  e.preventDefault();
                  if (dragIdx !== null) reorderColor(dragIdx, idx, resolveSwatchPos(e));
                  clearSwatchDrag();
                }}
                onClick={() => setSelectedIdx((prev) => (prev === idx ? null : idx))}
              />
            </Fragment>
          );
        })}
        {safeColors.length < maxColors ? (
          <button
            type="button"
            className={styles.addBtn}
            title="Add color"
            aria-label="Add color"
            onClick={addColor}
          >
            <IconPlus size={ICON_SIZE.sm} />
          </button>
        ) : null}
      </div>

      {activeIdx !== null && activeColor !== null ? (
        <div className={styles.editBar}>
          <input
            type="color"
            className={styles.colorInput}
            value={activeColor}
            aria-label="Pick color"
            onChange={(e) => updateColorAt(activeIdx, e.target.value)}
          />
          <input
            type="text"
            className={styles.hexInput}
            value={activeColor}
            aria-label="Hex color"
            onChange={(e) => {
              const valid = normalizeHex(e.target.value);
              if (valid) updateColorAt(activeIdx, valid);
            }}
          />
          <IconButton
            title="Remove color"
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
