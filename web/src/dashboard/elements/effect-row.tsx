import type { DecorEffect } from "@tinsl/shared";
import styles from "../elements-card.module.css";
import {
  ICON_SIZE,
  IconArrowDown,
  IconArrowUp,
  IconDuplicate,
  IconEye,
  IconEyeOff,
  IconTrash,
} from "../ui/icons.js";
import { EffectIcon, effectLabel } from "./effect-icon.js";

export interface EffectRowProps {
  trackId: string;
  eff: DecorEffect;
  selected: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onDragStart: () => void;
  onDrop: () => void;
  onSelect: (trackId: string, effectId: string, multi: boolean) => void;
  onMoveOrder: (trackId: string, effectId: string, direction: "up" | "down") => void;
  onToggleVisible: (trackId: string, effectId: string) => void;
  onDuplicate: (trackId: string, effectId: string) => void;
  onDelete: (trackId: string, effectId: string) => void;
}

export function EffectRow({
  trackId,
  eff,
  selected,
  canMoveUp,
  canMoveDown,
  onDragStart,
  onDrop,
  onSelect,
  onMoveOrder,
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
    <li
      className={cls}
      draggable
      onDragStart={(e) => {
        e.stopPropagation();
        onDragStart();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onDrop={(e) => {
        e.stopPropagation();
        onDrop();
      }}
    >
      <input
        type="checkbox"
        className={styles.rowCheck}
        checked={selected}
        aria-label={`Select ${effectLabel(eff)}`}
        onChange={() => onSelect(trackId, eff.id, true)}
      />
      <button
        type="button"
        className={styles.rowMain}
        onClick={(e) => onSelect(trackId, eff.id, e.metaKey || e.ctrlKey)}
      >
        <EffectIcon eff={eff} />
        <span className={styles.rowName}>{effectLabel(eff)}</span>
      </button>

      <div className={styles.rowActions}>
        {canMoveUp ? (
          <button
            type="button"
            className={styles.miniBtn}
            title="Bring forward (])"
            onClick={() => onMoveOrder(trackId, eff.id, "up")}
          >
            <IconArrowUp size={ICON_SIZE.xs} />
          </button>
        ) : null}
        {canMoveDown ? (
          <button
            type="button"
            className={styles.miniBtn}
            title="Send backward ([)"
            onClick={() => onMoveOrder(trackId, eff.id, "down")}
          >
            <IconArrowDown size={ICON_SIZE.xs} />
          </button>
        ) : null}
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
    </li>
  );
}
