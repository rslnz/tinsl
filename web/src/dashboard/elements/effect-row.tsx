import type { DecorEffect } from "@tinsl/shared";
import type { DragEvent } from "react";
import styles from "../elements-card.module.css";
import type { DropPosition } from "../state/layer-ops.js";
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
  isDragging: boolean;
  dropPosition: DropPosition | null;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onDragStart: () => void;
  onDragOver: (pos: DropPosition) => void;
  onDragEnd: () => void;
  onDrop: (pos: DropPosition) => void;
  onSelect: (trackId: string, effectId: string, multi: boolean) => void;
  onMoveOrder: (trackId: string, effectId: string, direction: "up" | "down") => void;
  onToggleVisible: (trackId: string, effectId: string) => void;
  onDuplicate: (trackId: string, effectId: string) => void;
  onDelete: (trackId: string, effectId: string) => void;
}

function resolveDropPos(e: DragEvent<HTMLElement>): DropPosition {
  const rect = e.currentTarget.getBoundingClientRect();
  return e.clientY < rect.top + rect.height / 2 ? "before" : "after";
}

export function EffectRow({
  trackId,
  eff,
  selected,
  isDragging,
  dropPosition,
  canMoveUp,
  canMoveDown,
  onDragStart,
  onDragOver,
  onDragEnd,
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
    isDragging ? styles.dragging : "",
    dropPosition === "before" ? styles.dropBefore : "",
    dropPosition === "after" ? styles.dropAfter : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <li
      className={cls}
      draggable
      onDragStart={(e) => {
        e.stopPropagation();
        e.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onDragOver(resolveDropPos(e));
      }}
      onDragEnd={(e) => {
        e.stopPropagation();
        onDragEnd();
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onDrop(resolveDropPos(e));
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
