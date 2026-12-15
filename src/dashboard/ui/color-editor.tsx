import type { ReactNode } from "react";
import type { ColorOrderMode, ColorPreset } from "../../shared/index.js";
import styles from "./color-editor.module.css";
import { ColorPicker } from "./color-picker.js";
import { ICON_SIZE, IconDice, IconPlus } from "./icons.js";
import { OrderToggle } from "./order-toggle.js";
import { Popover, popoverStyles } from "./popover.js";
import sectionStyles from "./section-header.module.css";
import { SequenceArrow } from "./sequence-arrow.js";
import { usePoolReorder } from "./use-pool-reorder.js";

export interface ColorEditorProps {
  colors: readonly string[];
  colorMode?: ColorOrderMode;
  presets?: readonly ColorPreset[];
  maxColors?: number;
  labelNote?: ReactNode;
  orderNote?: ReactNode;
  showOrderToggle?: boolean;
  onChangeColors: (colors: string[], record?: boolean) => void;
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

function ColorPalettes({
  presets,
  onPick,
}: {
  presets: readonly ColorPreset[];
  onPick: (colors: string[]) => void;
}) {
  return (
    <Popover
      trigger="Palettes"
      triggerQuiet
      triggerChevron
      triggerClassName={styles.paletteTrigger}
    >
      {(close) => (
        <PaletteItems
          presets={presets}
          onPick={(colors) => {
            onPick(colors);
            close();
          }}
        />
      )}
    </Popover>
  );
}

export function PaletteItems({
  presets,
  onPick,
}: {
  presets: readonly ColorPreset[];
  onPick: (colors: string[]) => void;
}) {
  return (
    <>
      {presets.map(([name, cols]) => (
        <button
          key={name}
          type="button"
          className={popoverStyles.item}
          onClick={() => {
            onPick([...cols]);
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
        }}
      >
        <span>Randomize</span>
        <IconDice size={ICON_SIZE.sm} />
      </button>
    </>
  );
}

export function ColorEditor({
  colors,
  colorMode = "seq",
  presets,
  maxColors = 7,
  labelNote,
  orderNote,
  showOrderToggle = true,
  onChangeColors,
  onChangeMode,
}: ColorEditorProps) {
  const safeColors = colors.length > 0 ? colors : ["#ffd28c"];

  const reorderColor = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx) return;

    const next = [...safeColors];
    const [moved] = next.splice(fromIdx, 1);
    if (!moved) return;

    next.splice(toIdx, 0, moved);
    onChangeColors(next);
  };

  const reorder = usePoolReorder(colorMode === "seq" && safeColors.length > 1, reorderColor);

  const updateColorAt = (idx: number, hex: string, record?: boolean) => {
    const next = [...safeColors];
    next[idx] = hex;
    onChangeColors(next, record);
  };

  const removeColorAt = (idx: number) => {
    if (safeColors.length <= 1) return;

    const next = safeColors.filter((_, i) => i !== idx);
    onChangeColors(next);
  };

  // Keep the picker mounted when a slot changes color or the add slot becomes a swatch.
  const slotCount = safeColors.length + Number(safeColors.length < maxColors);
  const slots = Array.from({ length: slotCount }, (_, index) => ({
    key: `slot-${index}`,
    index,
    hex: safeColors[index],
  }));

  return (
    <div className={sectionStyles.stack}>
      <div className={sectionStyles.row}>
        <span className={`${sectionStyles.label} ${sectionStyles.labelWithNote}`}>
          Colors{labelNote}
        </span>
        <div className={sectionStyles.actions}>
          {presets && <ColorPalettes presets={presets} onPick={onChangeColors} />}
          {showOrderToggle && onChangeMode && safeColors.length > 1 && (
            <OrderToggle
              value={colorMode}
              label="Color order"
              note={orderNote}
              onChange={onChangeMode}
            />
          )}
        </div>
      </div>

      <div className={styles.poolStack}>
        <ul className={styles.swatches} {...reorder}>
          {slots.map(({ hex, index: idx, key }) => {
            const canReorder = !!hex && safeColors.length > 1 && colorMode === "seq";

            return (
              <li key={key} data-move={canReorder ? idx : undefined} className={styles.swatchSlot}>
                {colorMode === "seq" && idx % 7 !== 0 && <SequenceArrow />}

                <Popover
                  triggerIcon
                  triggerClassName={
                    hex
                      ? `${styles.swatch} ${canReorder ? styles.swatchDraggable : ""}`
                      : styles.addSwatch
                  }
                  trigger={
                    hex ? (
                      <span className={styles.tileColor} style={{ background: hex }} />
                    ) : (
                      <IconPlus size={ICON_SIZE.sm} />
                    )
                  }
                  triggerTitle={hex ?? "Add color"}
                  triggerLabel={hex ? `Color ${idx + 1}: ${hex}` : "Add color"}
                >
                  {(close) => (
                    <ColorPicker
                      current={hex}
                      canRemove={safeColors.length > 1}
                      onRemove={
                        hex
                          ? () => {
                              removeColorAt(idx);
                              close();
                            }
                          : undefined
                      }
                      onPick={(color, record) => updateColorAt(idx, color, record)}
                      onPresetPicked={close}
                    />
                  )}
                </Popover>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
