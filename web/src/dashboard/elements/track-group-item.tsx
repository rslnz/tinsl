import type { DecorGroup, DecorTrack } from "@tinsl/shared";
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
  IconPlus,
  IconSnowCap,
  IconTinsel,
  IconTrash,
  IconUngroup,
} from "../ui/icons.js";
import { InlineRename } from "../ui/inline-rename.js";
import { Popover, popoverStyles } from "../ui/popover.js";
import { EffectRow } from "./effect-row.js";
import { TrackIcon } from "./track-icon.js";

export type TrackDropHint = DropPosition | "inside" | null;

export interface TrackGroupItemProps {
  track: DecorTrack;
  groups: readonly DecorGroup[];
  selected: boolean;
  selEffects: ReadonlySet<string>;
  isDraggingTrack: boolean;
  trackDropHint: TrackDropHint;
  draggingEffectId: string | null;
  effectDropHint: { effectId: string; pos: DropPosition } | null;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onDragStart: () => void;
  onDragOver: (pos: DropPosition) => void;
  onDragEnd: () => void;
  onDrop: (pos: DropPosition) => void;
  onDragEffectStart: (effectId: string) => void;
  onDragEffectOver: (effectId: string, pos: DropPosition) => void;
  onDropEffect: (targetEffectId: string, pos: DropPosition) => void;
  onSelectTrack: (trackId: string, multi: boolean) => void;
  onMoveTrack: (trackId: string, direction: "up" | "down") => void;
  onMoveEffectOrder: (trackId: string, effectId: string, direction: "up" | "down") => void;
  onToggleTrackVisible: (trackId: string, visible: boolean) => void;
  onRenameTrack: (trackId: string, name: string) => void;
  onDuplicateTrack: (trackId: string) => void;
  onDeleteTrack: (trackId: string) => void;
  onAddTrackToGroup: (trackId: string, groupId: string) => void;
  onRemoveTrackFromGroup: (trackId: string) => void;
  onAddEffect: (trackId: string, kind: "lights" | "tinsel" | "cap" | "icicles") => void;
  onSelectEffect: (trackId: string, effectId: string, multi: boolean) => void;
  onRenameEffect: (trackId: string, effectId: string, name: string) => void;
  onToggleEffectVisible: (trackId: string, effectId: string) => void;
  onDuplicateEffect: (trackId: string, effectId: string) => void;
  onDeleteEffect: (trackId: string, effectId: string) => void;
}

const ADD_EFFECT_ITEMS = [
  ["lights", "Lights", <IconBulb key="b" size={ICON_SIZE.sm} />],
  ["tinsel", "Tinsel", <IconTinsel key="t" size={ICON_SIZE.sm} />],
  ["cap", "Snow Cap", <IconSnowCap key="c" size={ICON_SIZE.sm} />],
  ["icicles", "Icicles", <IconIcicle key="i" size={ICON_SIZE.sm} />],
] as const;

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
  selEffects,
  isDraggingTrack,
  trackDropHint,
  draggingEffectId,
  effectDropHint,
  canMoveUp,
  canMoveDown,
  onDragStart,
  onDragOver,
  onDragEnd,
  onDrop,
  onDragEffectStart,
  onDragEffectOver,
  onDropEffect,
  onSelectTrack,
  onMoveTrack,
  onMoveEffectOrder,
  onToggleTrackVisible,
  onRenameTrack,
  onDuplicateTrack,
  onDeleteTrack,
  onAddTrackToGroup,
  onRemoveTrackFromGroup,
  onAddEffect,
  onSelectEffect,
  onRenameEffect,
  onToggleEffectVisible,
  onDuplicateEffect,
  onDeleteEffect,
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

  // Display top-most rendered effect first (reverse z-order)
  const reversedEffects = [...track.effects].reverse();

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
          onClick={(e) => onSelectTrack(track.id, e.metaKey || e.ctrlKey)}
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
        </button>

        <div className={styles.rowActions}>
          <Popover
            trigger={
              <span className={styles.miniBtn} title="Add effect">
                <IconPlus size={ICON_SIZE.xs} />
              </span>
            }
          >
            {(close) => (
              <>
                {ADD_EFFECT_ITEMS.map(([kind, text, icon]) => (
                  <button
                    key={kind}
                    type="button"
                    className={popoverStyles.item}
                    onClick={() => {
                      onAddEffect(track.id, kind);
                      close();
                    }}
                  >
                    <span>{text}</span>
                    {icon}
                  </button>
                ))}
              </>
            )}
          </Popover>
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

      {reversedEffects.length > 0 ? (
        <ul className={styles.effectList}>
          {reversedEffects.map((eff, revIdx) => (
            <EffectRow
              key={eff.id}
              trackId={track.id}
              eff={eff}
              selected={selEffects.has(eff.id)}
              isDragging={draggingEffectId === eff.id}
              dropPosition={effectDropHint?.effectId === eff.id ? effectDropHint.pos : null}
              canMoveUp={revIdx > 0}
              canMoveDown={revIdx < reversedEffects.length - 1}
              onDragStart={() => onDragEffectStart(eff.id)}
              onDragOver={(pos) => onDragEffectOver(eff.id, pos)}
              onDragEnd={onDragEnd}
              onDrop={(pos) => onDropEffect(eff.id, pos)}
              onSelect={onSelectEffect}
              onRename={onRenameEffect}
              onMoveOrder={onMoveEffectOrder}
              onToggleVisible={onToggleEffectVisible}
              onDuplicate={onDuplicateEffect}
              onDelete={onDeleteEffect}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
