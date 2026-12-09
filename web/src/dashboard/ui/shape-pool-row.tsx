import { isUrlRef } from "@tinsl/shared";
import type { DragEvent } from "react";
import { BulbShapeIcon } from "./bulb-shape-icon.js";
import { FlakeShapeIcon } from "./flake-shape-icon.js";
import { ICON_SIZE, IconClose } from "./icons.js";
import styles from "./shape-pool-editor.module.css";

export type PoolDropPos = "before" | "after";

export interface ShapePoolRowProps {
  kind: "bulb" | "flake";
  token: string;
  name: string;
  previewUrl: string | null;
  draggable: boolean;
  isDragging: boolean;
  dropPos: PoolDropPos | null;
  canRemove: boolean;
  onDragStart: () => void;
  onDragOver: (pos: PoolDropPos) => void;
  onDragEnd: () => void;
  onDrop: (pos: PoolDropPos) => void;
  onRemove: () => void;
}

function resolvePos(e: DragEvent<HTMLElement>): PoolDropPos {
  const rect = e.currentTarget.getBoundingClientRect();
  return e.clientY < rect.top + rect.height / 2 ? "before" : "after";
}

export function ShapePoolRow({
  kind,
  token,
  name,
  previewUrl,
  draggable,
  isDragging,
  dropPos,
  canRemove,
  onDragStart,
  onDragOver,
  onDragEnd,
  onDrop,
  onRemove,
}: ShapePoolRowProps) {
  const isAsset = token.startsWith("a:");
  const id = token.slice(2);
  const cls = [
    styles.poolRow,
    draggable ? styles.poolRowDraggable : "",
    isDragging ? styles.dragging : "",
    dropPos === "before" ? styles.dropBefore : "",
    dropPos === "after" ? styles.dropAfter : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <li
      draggable={draggable}
      className={cls}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        onDragOver(resolvePos(e));
      }}
      onDragEnd={onDragEnd}
      onDrop={(e) => {
        e.preventDefault();
        onDrop(resolvePos(e));
      }}
    >
      {draggable ? (
        <span className={styles.poolGrip} aria-hidden="true">
          ☰
        </span>
      ) : null}
      <span className={styles.poolPreview}>
        {isAsset && previewUrl ? (
          <img src={previewUrl} alt="" className={styles.poolThumb} />
        ) : kind === "bulb" ? (
          <BulbShapeIcon shape={id} size={ICON_SIZE.sm} />
        ) : (
          <FlakeShapeIcon shape={id} size={ICON_SIZE.sm} />
        )}
      </span>
      <span className={styles.poolName} title={isAsset && isUrlRef(id) ? id : name}>
        {name}
      </span>
      {canRemove ? (
        <button
          type="button"
          className={styles.rowRemove}
          aria-label={`Remove ${name}`}
          onClick={onRemove}
        >
          <IconClose size={ICON_SIZE.xs} />
        </button>
      ) : null}
    </li>
  );
}
