import { type DragEvent, useState } from "react";
import {
  type CanvasLayer,
  type DecorEffect,
  type DecorTrack,
  isDecorTrack,
} from "../../shared/index.js";
import styles from "../elements-card.module.css";
import type { DropPosition } from "../state/layer-ops.js";
import { IconButton } from "../ui/icon-button.js";
import {
  ICON_SIZE,
  IconArrowDown,
  IconArrowUp,
  IconBulb,
  IconCloudSnow,
  IconDuplicate,
  IconEdit,
  IconEye,
  IconEyeOff,
  IconIcicle,
  IconMore,
  IconSnowCap,
  IconTinsel,
  IconTrash,
} from "../ui/icons.js";
import { InlineRename } from "../ui/inline-rename.js";
import listStyles from "../ui/list.module.css";
import { Popover, popoverStyles } from "../ui/popover.js";
import reorderStyles from "../ui/reorder.module.css";
import { TrackIcon } from "./track-icon.js";

export type TrackDropHint = DropPosition | "inside" | null;

export interface LayerItemProps {
  track: CanvasLayer;
  selected: boolean;
  isDraggingTrack: boolean;
  trackDropHint: TrackDropHint;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onDragStart: () => void;
  onDragOver: (pos: DropPosition) => void;
  onDragEnd: () => void;
  onDrop: (pos: DropPosition) => void;
  onSelectTrack: (trackId: string, multi: boolean) => void;
  onMoveTrack: (trackId: string, direction: "up" | "down") => void;
  onToggleTrackVisible: (trackId: string, visible: boolean) => void;
  onRenameTrack: (trackId: string, name: string) => void;
  onDuplicateTrack: (trackId: string) => void;
  onDeleteTrack: (trackId: string) => void;
}

function renderEffectBadgeIcon(eff: DecorEffect) {
  if (eff.type === "cap") return <IconSnowCap size={ICON_SIZE.xs} />;
  if (eff.type === "icicles") return <IconIcicle size={ICON_SIZE.xs} />;
  if (eff.type === "tinsel" || eff.kind === "tinsel") return <IconTinsel size={ICON_SIZE.xs} />;
  return <IconBulb size={ICON_SIZE.xs} />;
}

function TrackMenuContent({
  track,
  canMoveUp,
  canMoveDown,
  onStartRename,
  onMoveTrack,
  onDuplicateTrack,
  onDeleteTrack,
  close,
}: {
  track: CanvasLayer;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onStartRename: () => void;
  onMoveTrack: (trackId: string, direction: "up" | "down") => void;
  onDuplicateTrack: (trackId: string) => void;
  onDeleteTrack: (trackId: string) => void;
  close: () => void;
}) {
  return (
    <>
      <button
        type="button"
        className={popoverStyles.item}
        onClick={() => {
          close();
          onStartRename();
        }}
      >
        <span>Rename</span>
        <IconEdit size={ICON_SIZE.sm} />
      </button>
      {canMoveUp ? (
        <button
          type="button"
          className={popoverStyles.item}
          onClick={() => {
            onMoveTrack(track.id, "up");
            close();
          }}
        >
          <span>Bring forward</span>
          <IconArrowUp size={ICON_SIZE.sm} />
        </button>
      ) : null}
      {canMoveDown ? (
        <button
          type="button"
          className={popoverStyles.item}
          onClick={() => {
            onMoveTrack(track.id, "down");
            close();
          }}
        >
          <span>Send backward</span>
          <IconArrowDown size={ICON_SIZE.sm} />
        </button>
      ) : null}
      <div className={popoverStyles.divider} />
      <button
        type="button"
        className={popoverStyles.item}
        onClick={() => {
          onDuplicateTrack(track.id);
          close();
        }}
      >
        <span>Duplicate</span>
        <IconDuplicate size={ICON_SIZE.sm} />
      </button>
      <button
        type="button"
        className={`${popoverStyles.item} ${popoverStyles.itemDanger}`}
        onClick={() => {
          onDeleteTrack(track.id);
          close();
        }}
      >
        <span>Delete</span>
        <IconTrash size={ICON_SIZE.sm} />
      </button>
    </>
  );
}

function resolveDropPos(e: DragEvent<HTMLElement>): DropPosition {
  const rect = e.currentTarget.getBoundingClientRect();
  return e.clientY < rect.top + rect.height / 2 ? "before" : "after";
}

function EffectBadges({ effects }: { effects: readonly DecorEffect[] }) {
  if (!effects.length) return null;

  const shown = effects.slice(0, 4);
  const extra = effects.length - shown.length;
  return (
    <span className={styles.effectBadges} aria-hidden="true">
      {shown.map((effect) => (
        <span
          key={effect.id}
          className={`${styles.effectBadge} ${effect.visible === false ? styles.effectBadgeHidden : ""}`}
        >
          {renderEffectBadgeIcon(effect)}
        </span>
      ))}
      {extra > 0 && <span className={styles.groupCount}>+{extra}</span>}
    </span>
  );
}

function layerLabel(line?: DecorTrack): string {
  if (!line) return "Atmosphere";
  return line.kind === "edges" ? "Frame" : "Line";
}

export function LayerItem({
  track,
  selected,
  isDraggingTrack,
  trackDropHint,
  canMoveUp,
  canMoveDown,
  onDragStart,
  onDragOver,
  onDragEnd,
  onDrop,
  onSelectTrack,
  onMoveTrack,
  onToggleTrackVisible,
  onRenameTrack,
  onDuplicateTrack,
  onDeleteTrack,
}: LayerItemProps) {
  const [renaming, setRenaming] = useState(false);
  const hidden = track.visible === false;
  const line = isDecorTrack(track) ? track : undefined;
  const fallbackLabel = layerLabel(line);
  const label = track.name || fallbackLabel;
  const rowCls = [
    styles.row,
    listStyles.selectable,
    hidden ? styles.rowHidden : "",
    trackDropHint === "inside" ? styles.dropInside : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <li
      className={`${styles.trackGroup} ${reorderStyles.target}`}
      data-drop={trackDropHint ?? undefined}
      data-dragging={isDraggingTrack || undefined}
      draggable={!renaming}
      onDragStart={(e) => {
        if (renaming) return;
        e.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onDragOver(resolveDropPos(e));
      }}
      onDragEnd={onDragEnd}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onDrop(resolveDropPos(e));
      }}
    >
      <div className={rowCls} data-selected={selected} data-track-id={track.id}>
        <input
          type="checkbox"
          className={styles.rowCheck}
          checked={selected}
          aria-label={`Select ${label}`}
          onChange={() => onSelectTrack(track.id, true)}
        />
        {renaming ? (
          <div className={styles.rowMain}>
            <InlineRename
              value={track.name ?? ""}
              placeholder={fallbackLabel}
              trigger="none"
              editing
              onEditingChange={setRenaming}
              onCommit={(name) => onRenameTrack(track.id, name)}
              ariaLabel="Element name"
            />
          </div>
        ) : (
          <button
            type="button"
            className={styles.rowMain}
            onClick={(event) =>
              onSelectTrack(track.id, event.metaKey || event.ctrlKey || event.shiftKey)
            }
            onDoubleClick={() => setRenaming(true)}
          >
            {line ? <TrackIcon track={line} /> : <IconCloudSnow size={ICON_SIZE.sm} />}
            <span className={styles.rowName}>{label}</span>
            {line && <EffectBadges effects={line.effects} />}
          </button>
        )}

        <div className={styles.rowActions}>
          <IconButton
            quiet
            title={hidden ? "Show element" : "Hide element"}
            onClick={() => onToggleTrackVisible(track.id, hidden)}
          >
            {hidden ? <IconEyeOff size={ICON_SIZE.sm} /> : <IconEye size={ICON_SIZE.sm} />}
          </IconButton>
          <Popover
            triggerIcon
            triggerQuiet
            triggerLabel="Element options"
            trigger={<IconMore size={ICON_SIZE.sm} />}
          >
            {(close) => (
              <TrackMenuContent
                track={track}
                canMoveUp={canMoveUp}
                canMoveDown={canMoveDown}
                onStartRename={() => setRenaming(true)}
                onMoveTrack={onMoveTrack}
                onDuplicateTrack={onDuplicateTrack}
                onDeleteTrack={onDeleteTrack}
                close={close}
              />
            )}
          </Popover>
        </div>
      </div>
    </li>
  );
}
