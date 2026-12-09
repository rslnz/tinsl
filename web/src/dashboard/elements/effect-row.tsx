import type { DecorEffect } from "@tinsl/shared";
import styles from "../elements-card.module.css";
import { ICON_SIZE, IconDuplicate, IconEye, IconEyeOff, IconTrash } from "../ui/icons.js";
import { EffectIcon, effectLabel } from "./effect-icon.js";

export interface EffectRowProps {
  trackId: string;
  eff: DecorEffect;
  selected: boolean;
  onSelect: (trackId: string, effectId: string, multi: boolean) => void;
  onToggleVisible: (trackId: string, effectId: string) => void;
  onDuplicate: (trackId: string, effectId: string) => void;
  onDelete: (trackId: string, effectId: string) => void;
}

export function EffectRow({
  trackId,
  eff,
  selected,
  onSelect,
  onToggleVisible,
  onDuplicate,
  onDelete,
}: EffectRowProps) {
  const hidden = eff.visible === false;
  const cls = [
    styles.row,
    styles.rowEffect,
    selected ? styles.rowActive : "",
    hidden ? styles.rowHidden : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={cls}>
      <button
        type="button"
        className={styles.rowMain}
        onClick={(e) => onSelect(trackId, eff.id, e.metaKey || e.ctrlKey)}
      >
        <EffectIcon eff={eff} />
        <span className={styles.rowName}>{effectLabel(eff)}</span>
      </button>

      <div className={styles.rowActions}>
        <button
          type="button"
          className={styles.miniBtn}
          title={hidden ? "Show effect" : "Hide effect"}
          onClick={() => onToggleVisible(trackId, eff.id)}
        >
          {hidden ? <IconEyeOff size={ICON_SIZE.xs} /> : <IconEye size={ICON_SIZE.xs} />}
        </button>
        <button
          type="button"
          className={styles.miniBtn}
          title="Duplicate effect"
          onClick={() => onDuplicate(trackId, eff.id)}
        >
          <IconDuplicate size={ICON_SIZE.xs} />
        </button>
        <button
          type="button"
          className={`${styles.miniBtn} ${styles.miniBtnDanger}`}
          title="Delete effect"
          onClick={() => onDelete(trackId, eff.id)}
        >
          <IconTrash size={ICON_SIZE.xs} />
        </button>
      </div>
    </div>
  );
}
