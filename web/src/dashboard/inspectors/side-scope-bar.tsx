import type { DecorEffect } from "@tinsl/shared";
import { SIDE_LABELS } from "../state/presets.js";
import { IconReset } from "../ui/icons.js";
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
      <div className={styles.row}>
        <span className={styles.rowLabel}>Side Scope</span>
        {hasAnyOverride ? (
          <button type="button" className={styles.smallBtn} onClick={onResetAllSides}>
            <IconReset size={12} />
            <span>Reset</span>
          </button>
        ) : null}
      </div>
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
