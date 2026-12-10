import { isUrlRef } from "../../shared/index.js";
import { BulbShapeIcon } from "./bulb-shape-icon.js";
import { FlakeShapeIcon } from "./flake-shape-icon.js";
import { IconButton } from "./icon-button.js";
import { ICON_SIZE, IconTrash } from "./icons.js";
import reorderStyles from "./reorder.module.css";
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
  onDragOver: () => void;
  onDragEnd: () => void;
  onDrop: () => void;
  onRemove: () => void;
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
  const cls = `${styles.poolRow} ${reorderStyles.target} ${draggable ? styles.poolRowDraggable : ""}`;

  return (
    <li
      draggable={draggable}
      className={cls}
      data-drop={dropPos ?? undefined}
      data-dragging={isDragging || undefined}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        onDragOver();
      }}
      onDragEnd={onDragEnd}
      onDrop={(e) => {
        e.preventDefault();
        onDrop();
      }}
    >
      {draggable ? (
        <span className={styles.poolGrip} aria-hidden="true">
          ☰
        </span>
      ) : null}
      <span className={styles.poolPreview}>
        {isAsset && previewUrl ? (
          <img src={previewUrl} alt="" className={styles.poolThumb} width={18} height={18} />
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
        <IconButton title={`Remove ${name}`} quiet danger onClick={onRemove}>
          <IconTrash size={ICON_SIZE.sm} />
        </IconButton>
      ) : null}
    </li>
  );
}
