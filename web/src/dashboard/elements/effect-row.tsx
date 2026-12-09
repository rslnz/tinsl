import type { DecorEffect } from "@tinsl/shared";
import { type DragEvent, useState } from "react";
import styles from "../elements-card.module.css";
import type { DropPosition } from "../state/layer-ops.js";
import {
  ICON_SIZE,
  IconArrowDown,
  IconArrowUp,
  IconDuplicate,
  IconEdit,
  IconEye,
  IconEyeOff,
  IconMore,
  IconTrash,
} from "../ui/icons.js";
import { InlineRename } from "../ui/inline-rename.js";
import { Popover, popoverStyles } from "../ui/popover.js";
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
  onRename: (trackId: string, effectId: string, name: string) => void;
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
  onRename,
  onMoveOrder,
  onToggleVisible,
  onDuplicate,
  onDelete,
}: EffectRowProps) {
  const [renaming, setRenaming] = useState(false);
  const hidden = eff.visible === false;
  const defaultLabel = effectLabel({ ...eff, name: undefined });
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
      data-effect-id={eff.id}
      draggable={!renaming}
      onDragStart={(e) => {
        if (renaming) return;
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
        onDoubleClick={(e) => {
          e.stopPropagation();
          setRenaming(true);
        }}
      >
        <EffectIcon eff={eff} />
        <InlineRename
          value={eff.name ?? ""}
          placeholder={defaultLabel}
          trigger="none"
          editing={renaming}
          onEditingChange={setRenaming}
          onCommit={(name) => onRename(trackId, eff.id, name)}
          ariaLabel="Effect name"
        />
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
        <Popover
          trigger={
            <span className={styles.miniBtn} title="More actions">
              <IconMore size={ICON_SIZE.xs} />
            </span>
          }
        >
          {(close) => (
            <>
              <button
                type="button"
                className={popoverStyles.item}
                onClick={() => {
                  close();
                  setRenaming(true);
                }}
              >
                <span>Rename</span>
                <IconEdit size={ICON_SIZE.xs} />
              </button>
              {canMoveUp ? (
                <button
                  type="button"
                  className={popoverStyles.item}
                  onClick={() => {
                    onMoveOrder(trackId, eff.id, "up");
                    close();
                  }}
                >
                  <span>Bring forward</span>
                  <IconArrowUp size={ICON_SIZE.xs} />
                </button>
              ) : null}
              {canMoveDown ? (
                <button
                  type="button"
                  className={popoverStyles.item}
                  onClick={() => {
                    onMoveOrder(trackId, eff.id, "down");
                    close();
                  }}
                >
                  <span>Send backward</span>
                  <IconArrowDown size={ICON_SIZE.xs} />
                </button>
              ) : null}
              <button
                type="button"
                className={popoverStyles.item}
                onClick={() => {
                  onDuplicate(trackId, eff.id);
                  close();
                }}
              >
                <span>Duplicate</span>
                <IconDuplicate size={ICON_SIZE.xs} />
              </button>
              <div className={popoverStyles.divider} />
              <button
                type="button"
                className={`${popoverStyles.item} ${popoverStyles.itemDanger}`}
                onClick={() => {
                  onDelete(trackId, eff.id);
                  close();
                }}
              >
                <span>Delete</span>
                <IconTrash size={ICON_SIZE.xs} />
              </button>
            </>
          )}
        </Popover>
      </div>
    </li>
  );
}
