import type { ColorOrderMode, ColorPreset } from "@tinsl/shared";
import { useState } from "react";
import styles from "./color-editor.module.css";
import { IconButton } from "./icon-button.js";
import { ICON_SIZE, IconChevronDown, IconDice, IconPlus, IconShuffle, IconTrash } from "./icons.js";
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
  const activeIdx = selectedIdx !== null && selectedIdx < safeColors.length ? selectedIdx : null;
  const activeColor = activeIdx !== null ? (safeColors[activeIdx] ?? "#ffd28c") : null;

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
      <div className={styles.swatches}>
        {swatchEntries.map(({ hex, idx, key }) => (
          <button
            key={key}
            type="button"
            draggable={safeColors.length > 1}
            className={`${styles.swatch} ${activeIdx === idx ? styles.swatchSelected : ""}`}
            style={{ background: hex }}
            title={`Edit color ${hex} (drag to reorder)`}
            aria-label={`Color ${idx + 1}: ${hex}`}
            aria-pressed={activeIdx === idx}
            onDragStart={() => setDragIdx(idx)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (dragIdx !== null) reorderColor(dragIdx, idx);
              setDragIdx(null);
            }}
            onClick={() => setSelectedIdx((prev) => (prev === idx ? null : idx))}
          />
        ))}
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

      <div className={styles.footerRow}>
        <Popover
          align="left"
          trigger={
            <span className={styles.templateTrigger}>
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

        {showOrderToggle && onChangeMode ? (
          <IconButton
            title={colorMode === "random" ? "Shuffle colors: On" : "Shuffle colors: Off"}
            active={colorMode === "random"}
            onClick={() => onChangeMode(colorMode === "random" ? "seq" : "random")}
          >
            <IconShuffle size={ICON_SIZE.sm} />
          </IconButton>
        ) : null}
      </div>
    </div>
  );
}
