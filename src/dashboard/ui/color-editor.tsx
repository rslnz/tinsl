import { type ReactNode, type SyntheticEvent, useEffect, useState } from "react";
import type { ColorOrderMode, ColorPreset } from "../../shared/index.js";
import { Button } from "./button.js";
import styles from "./color-editor.module.css";
import { ColorPicker } from "./color-picker.js";
import { toHex } from "./color-plane.js";
import { ICON_SIZE, IconDice, IconPlus } from "./icons.js";
import { moveItem } from "./move-item.js";
import { OrderToggle, SequenceArrow } from "./order-toggle.js";
import { Popover, PopoverChevron, popoverStyles } from "./popover.js";
import sectionStyles from "./section-header.module.css";
import { PoolList, PoolSlot } from "./sortable-pool.js";

interface ColorEditorProps {
  colors: readonly string[];
  colorMode?: ColorOrderMode;
  presets?: readonly ColorPreset[];
  maxColors?: number;
  fixedCount?: boolean;
  onLineHover?: (index: number | null) => void;
  labelNote?: ReactNode;
  onChangeColors: (colors: string[], record?: boolean) => void;
  onChangeMode?: (mode: ColorOrderMode) => void;
}

function randomHarmoniousPalette(): string[] {
  const baseHue = Math.floor(Math.random() * 360);
  const count = 3 + Math.floor(Math.random() * 2);
  const step = 30 + Math.floor(Math.random() * 45);

  return Array.from({ length: count }, (_, i) =>
    toHex({
      h: (baseHue + i * step) % 360,
      s: 0.45 + Math.random() * 0.25,
      v: 0.85 + Math.random() * 0.14,
    }),
  );
}

function ColorPalettes({
  label,
  colors,
  presets,
  onPick,
}: {
  label: string;
  colors: readonly string[];
  presets: readonly ColorPreset[];
  onPick: (colors: string[]) => void;
}) {
  return (
    <Popover
      align="left"
      title="Color palettes"
      focusOptions
      trigger={(trigger) => (
        <Button
          {...trigger}
          quiet
          className={styles.paletteTrigger}
          aria-label="Color palettes"
          title="Color palettes"
        >
          {label}
          <PopoverChevron />
        </Button>
      )}
    >
      {(close) => (
        <PaletteItems
          colors={colors}
          presets={presets}
          onPick={(next) => {
            onPick(next);
            close();
          }}
        />
      )}
    </Popover>
  );
}

function samePalette(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((c, i) => c.toLowerCase() === b[i]?.toLowerCase());
}

function PaletteItems({
  colors,
  presets,
  onPick,
}: {
  colors: readonly string[];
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
          aria-pressed={samePalette(cols, colors)}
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
      <div className={popoverStyles.divider} />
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
  fixedCount = false,
  onLineHover,
  labelNote,
  onChangeColors,
  onChangeMode,
}: ColorEditorProps) {
  useEffect(() => () => onLineHover?.(null), [onLineHover]);
  const safeColors = colors.length > 0 ? colors : ["#ffd28c"];

  // Slot identity follows a drag even when colors repeat or an open picker edits its value.
  const [keys, setKeys] = useState<number[]>([]);
  const move = (from: number, to: number) => {
    const next = moveItem(safeColors, from, to);
    if (!next) return;
    const ids = Array.from(
      { length: Math.max(safeColors.length, keys.length) },
      (_, index) => keys[index] ?? index,
    );
    setKeys(moveItem(ids, from, to) ?? ids);
    onChangeColors(next);
  };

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
  const slotCount = safeColors.length + Number(!fixedCount && safeColors.length < maxColors);
  const slots = Array.from({ length: slotCount }, (_, index) => ({
    key: keys[index] ?? index,
    index,
    hex: safeColors[index],
  }));

  const label = maxColors === 1 ? "Color" : "Colors";

  return (
    <div className={sectionStyles.stack}>
      <div className={sectionStyles.row}>
        <div className={`${sectionStyles.label} ${sectionStyles.labelWithNote}`}>
          {presets ? (
            <ColorPalettes
              label={label}
              colors={safeColors}
              presets={presets}
              onPick={onChangeColors}
            />
          ) : (
            label
          )}
          {labelNote}
        </div>
        {onChangeMode && safeColors.length > 1 && (
          <div className={sectionStyles.actions}>
            <OrderToggle value={colorMode} title="Shuffle colors" onChange={onChangeMode} />
          </div>
        )}
      </div>

      <div className={styles.poolStack}>
        <PoolList onMove={move}>
          {slots.map(({ hex, index: idx, key }) => {
            const canReorder = !!hex && safeColors.length > 1 && colorMode === "seq";
            const meta = colorLabels(onLineHover, hex, idx);

            return (
              <PoolSlot
                key={key}
                index={idx}
                enabled={canReorder}
                {...lineEvents(hex ? onLineHover : undefined, idx)}
              >
                {!onLineHover && colorMode === "seq" && <SequenceArrow />}

                <Popover
                  title={meta.screenTitle}
                  onDismiss={meta.onDismiss}
                  trigger={(trigger) => (
                    <Button
                      {...trigger}
                      iconOnly
                      className={
                        hex
                          ? `${styles.swatch} ${canReorder ? styles.swatchDraggable : ""}`
                          : styles.addSwatch
                      }
                      aria-label={meta.label}
                      title={meta.title}
                    >
                      {hex ? (
                        <span className={styles.tileColor} style={{ background: hex }}>
                          {onLineHover && <span className={styles.lineNumber}>{idx + 1}</span>}
                        </span>
                      ) : (
                        <IconPlus size={ICON_SIZE.sm} />
                      )}
                    </Button>
                  )}
                >
                  {(close) => (
                    <ColorPicker
                      current={hex}
                      canRemove={safeColors.length > 1}
                      onRemove={
                        hex && !fixedCount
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
              </PoolSlot>
            );
          })}
        </PoolList>
      </div>
    </div>
  );
}

function lineEvents(hover: ColorEditorProps["onLineHover"], index: number) {
  if (!hover) return;
  const enter = () => hover(index);
  const leave = (event: SyntheticEvent<HTMLLIElement>) => {
    if (!event.currentTarget.querySelector('[aria-expanded="true"]')) hover(null);
  };

  function focus(event: SyntheticEvent<HTMLLIElement>) {
    if (event.target instanceof Element && event.target.matches(":focus-visible")) enter();
  }

  return {
    onPointerEnter: enter,
    onPointerLeave: leave,
    onFocus: focus,
    onBlur: leave,
    onPointerDown: enter,
  };
}

function colorLabels(
  hover: ColorEditorProps["onLineHover"],
  hex: string | undefined,
  index: number,
) {
  if (hover && hex)
    return {
      screenTitle: `Line ${index + 1}`,
      label: `Line ${index + 1}: ${hex}`,
      title: `Line ${index + 1} · ${hex}`,
      onDismiss: () => hover(null),
    };
  return {
    screenTitle: hex ? `Color ${index + 1}` : "Add color",
    title: hex ?? "Add color",
    label: hex ? `Color ${index + 1}: ${hex}` : "Add color",
  };
}
