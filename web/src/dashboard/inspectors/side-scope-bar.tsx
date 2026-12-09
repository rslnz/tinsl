import type { DecorEffect, DecorTrack, Point2D } from "@tinsl/shared";
import { SIDE_LABELS } from "../state/presets.js";
import { FieldRow } from "../ui/field-row.js";
import { ICON_SIZE, IconReset } from "../ui/icons.js";
import { SideMaskIcon } from "../ui/side-mask-icon.js";
import { Switch } from "../ui/switch.js";
import styles from "./inspectors.module.css";

export interface SideScopeBarProps {
  track: DecorTrack;
  effect: DecorEffect;
  selectedSide: number | null;
  onSelectSide: (side: number | null) => void;
  onToggleSideVisible: (visible: boolean) => void;
  onResetSide: () => void;
  onResetAllSides: () => void;
}

const DEFAULT_CORNERS: readonly Point2D[] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

function getEnabledSides(track: DecorTrack, effect: DecorEffect): number[] {
  const edges = Number.isInteger(track.edges) ? (track.edges as number) : 15;
  const corners = track.corners?.length === 4 ? track.corners : DEFAULT_CORNERS;
  return [0, 1, 2, 3].filter((idx) => {
    if (!(edges & (1 << idx))) return false;
    if (effect.type === "cap") {
      const a = corners[idx];
      const b = corners[(idx + 1) % 4];
      return a && b ? Math.abs(b[0] - a[0]) > 0.005 : false;
    }
    return true;
  });
}

export function SideScopeBar({
  track,
  effect,
  selectedSide,
  onSelectSide,
  onToggleSideVisible,
  onResetSide,
  onResetAllSides,
}: SideScopeBarProps) {
  const enabledSides = getEnabledSides(track, effect);
  const overrideCount = effect.sideOverrides ? Object.keys(effect.sideOverrides).length : 0;
  const activeSideOv =
    selectedSide !== null ? effect.sideOverrides?.[String(selectedSide)] : undefined;
  const sideVisible = activeSideOv?.visible !== false;

  if (enabledSides.length === 0) {
    return <FieldRow label="No horizontal sides active for Snow Cap" />;
  }

  return (
    <>
      <FieldRow label="Side Scope">
        {selectedSide !== null && activeSideOv ? (
          <button type="button" className={styles.smallBtn} onClick={onResetSide}>
            <IconReset size={ICON_SIZE.xs} />
            <span>Reset Side</span>
          </button>
        ) : overrideCount > 0 ? (
          <button type="button" className={styles.smallBtn} onClick={onResetAllSides}>
            <IconReset size={ICON_SIZE.xs} />
            <span>Reset All</span>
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
        {enabledSides.map((idx) => {
          const label = SIDE_LABELS[idx] ?? String(idx);
          const hasOv = Boolean(effect.sideOverrides?.[String(idx)]);
          return (
            <button
              key={label}
              type="button"
              title={label}
              aria-label={label}
              className={`${styles.sideBtn} ${selectedSide === idx ? styles.sideBtnActive : ""}`}
              onClick={() => onSelectSide(idx)}
            >
              <SideMaskIcon mask={1 << idx} />
              {hasOv ? <span className={styles.sideDot} /> : null}
            </button>
          );
        })}
      </div>

      {selectedSide !== null ? (
        <FieldRow label={`Visible on ${SIDE_LABELS[selectedSide] ?? "Side"}`}>
          <Switch
            label="Visible on side"
            checked={sideVisible}
            onChange={(checked) => onToggleSideVisible(checked)}
          />
        </FieldRow>
      ) : null}
    </>
  );
}
