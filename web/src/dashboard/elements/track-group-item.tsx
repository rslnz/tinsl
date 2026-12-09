import type { DecorEffect, DecorGroup, DecorTrack } from "@tinsl/shared";
import { type DragEvent, useState } from "react";
import styles from "../elements-card.module.css";
import type { DropPosition } from "../state/layer-ops.js";
import {
  ICON_SIZE,
  IconArrowDown,
  IconArrowUp,
  IconBulb,
  IconDuplicate,
  IconEdit,
  IconEye,
  IconEyeOff,
  IconFolder,
  IconIcicle,
  IconMore,
  IconSnowCap,
  IconTinsel,
  IconTrash,
  IconUngroup,
} from "../ui/icons.js";
import { InlineRename } from "../ui/inline-rename.js";
import { Popover, popoverStyles } from "../ui/popover.js";
import { TrackIcon } from "./track-icon.js";

export type TrackDropHint = DropPosition | "inside" | null;

export interface TrackGroupItemProps {
  track: DecorTrack;
  groups: readonly DecorGroup[];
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
  onAddTrackToGroup: (trackId: string, groupId: string) => void;
  onRemoveTrackFromGroup: (trackId: string) => void;
}

function renderEffectBadgeIcon(eff: DecorEffect) {
  if (eff.type === "cap") return <IconSnowCap size={ICON_SIZE.xs} />;
  if (eff.type === "icicles") return <IconIcicle size={ICON_SIZE.xs} />;
  if (eff.type === "tinsel" || eff.kind === "tinsel") return <IconTinsel size={ICON_SIZE.xs} />;
  return <IconBulb size={ICON_SIZE.xs} />;
}

function TrackMenuContent({
  track,
  groups,
  canMoveUp,
  canMoveDown,
  onStartRename,
  onMoveTrack,
  onAddToGroup,
  onRemoveFromGroup,
  onDuplicateTrack,
  onDeleteTrack,
  close,
}: {
  track: DecorTrack;
  groups: readonly DecorGroup[];
  canMoveUp: boolean;
  canMoveDown: boolean;
  onStartRename: () => void;
  onMoveTrack: (trackId: string, direction: "up" | "down") => void;
  onAddToGroup: (trackId: string, groupId: string) => void;
  onRemoveFromGroup: (trackId: string) => void;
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
      {track.groupId ? (
        <button
          type="button"
          className={popoverStyles.item}
          onClick={() => {
            onRemoveFromGroup(track.id);
            close();
          }}
        >
          <span>Remove from group</span>
          <IconUngroup size={ICON_SIZE.sm} />
        </button>
      ) : groups.length > 0 ? (
        <>
          <div className={popoverStyles.divider} />
          <div className={popoverStyles.sectionLabel}>Add to group</div>
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              className={popoverStyles.item}
              onClick={() => {
                onAddToGroup(track.id, g.id);
                close();
              }}
            >
              <span>{g.name}</span>
              <IconFolder size={ICON_SIZE.sm} />
            </button>
          ))}
        </>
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

export function TrackGroupItem({
  track,
  groups,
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
  onAddTrackToGroup,
  onRemoveTrackFromGroup,
}: TrackGroupItemProps) {
  const [renaming, setRenaming] = useState(false);
  const hidden = track.visible === false;
  const fallbackLabel = track.kind === "edges" ? "Frame" : "Line";
  const label = track.name || fallbackLabel;
  const groupCls = [
    styles.trackGroup,
    isDraggingTrack ? styles.dragging : "",
    trackDropHint === "before" ? styles.dropBefore : "",
    trackDropHint === "after" ? styles.dropAfter : "",
  ]
    .filter(Boolean)
    .join(" ");
  const rowCls = [
    styles.row,
    selected ? styles.rowActive : "",
    hidden ? styles.rowHidden : "",
    trackDropHint === "inside" ? styles.dropInside : "",
  ]
    .filter(Boolean)
    .join(" ");

  const shownBadges = track.effects.slice(0, 4);
  const extraCount = track.effects.length - shownBadges.length;

  return (
    <li
      className={groupCls}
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
      <div className={rowCls} data-track-id={track.id}>
        <input
          type="checkbox"
          className={styles.rowCheck}
          checked={selected}
          aria-label={`Select ${label}`}
          onChange={() => onSelectTrack(track.id, true)}
        />
        <button
          type="button"
          className={styles.rowMain}
          onClick={(e) => onSelectTrack(track.id, e.metaKey || e.ctrlKey || e.shiftKey)}
          onDoubleClick={(e) => {
            e.stopPropagation();
            setRenaming(true);
          }}
        >
          <TrackIcon track={track} />
          <InlineRename
            value={track.name ?? ""}
            placeholder={fallbackLabel}
            trigger="none"
            editing={renaming}
            onEditingChange={setRenaming}
            onCommit={(name) => onRenameTrack(track.id, name)}
            ariaLabel="Element name"
          />
          {!renaming && shownBadges.length > 0 ? (
            <span className={styles.effectBadges} aria-hidden="true">
              {shownBadges.map((eff) => (
                <span
                  key={eff.id}
                  className={`${styles.effectBadge} ${eff.visible === false ? styles.effectBadgeHidden : ""}`}
                >
                  {renderEffectBadgeIcon(eff)}
                </span>
              ))}
              {extraCount > 0 ? <span className={styles.groupCount}>+{extraCount}</span> : null}
            </span>
          ) : null}
        </button>

        <div className={styles.rowActions}>
          <button
            type="button"
            className={styles.miniBtn}
            title={hidden ? "Show element" : "Hide element"}
            onClick={() => onToggleTrackVisible(track.id, hidden)}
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
              <TrackMenuContent
                track={track}
                groups={groups}
                canMoveUp={canMoveUp}
                canMoveDown={canMoveDown}
                onStartRename={() => setRenaming(true)}
                onMoveTrack={onMoveTrack}
                onAddToGroup={onAddTrackToGroup}
                onRemoveFromGroup={onRemoveTrackFromGroup}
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
