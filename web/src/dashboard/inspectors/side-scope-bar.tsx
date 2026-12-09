import type { DecorEffect } from "@tinsl/shared";
import { SIDE_LABELS } from "../state/presets.js";
import { FieldRow } from "../ui/field-row.js";
import { ICON_SIZE, IconReset } from "../ui/icons.js";
import styles from "./inspectors.module.css";

export interface SideScopeBarProps {
  effect: DecorEffect;
  selectedSide: number | null;
  onSelectSide: (side: number | null) => void;
  onResetAllSides: () => void;
}

export function SideScopeBar({
  effect,
  selectedSide,
  onSelectSide,
  onResetAllSides,
}: SideScopeBarProps) {
  const hasAnyOverride = Boolean(
    effect.sideOverrides && Object.keys(effect.sideOverrides).length > 0,
  );

  return (
    <>
      <FieldRow label="Side Scope">
        {hasAnyOverride ? (
          <button type="button" className={styles.smallBtn} onClick={onResetAllSides}>
            <IconReset size={ICON_SIZE.xs} />
            <span>Reset</span>
          </button>
        ) : null}
      </FieldRow>
      <div className={styles.sideBar}>
        <button
          type="button"
          className={`${styles.sideBtn} ${selectedSide === null ? styles.sideBtnActive : ""}`}
          onClick={() => onSelectSide(null)}
        >
          All
        </button>
        {SIDE_LABELS.map((label, idx) => {
          const hasOv = Boolean(effect.sideOverrides?.[String(idx)]);
          return (
            <button
              key={label}
              type="button"
              className={`${styles.sideBtn} ${selectedSide === idx ? styles.sideBtnActive : ""}`}
              onClick={() => onSelectSide(idx)}
            >
              {label[0]}
              {hasOv ? <span className={styles.sideDot} /> : null}
            </button>
          );
        })}
      </div>
    </>
  );
}
