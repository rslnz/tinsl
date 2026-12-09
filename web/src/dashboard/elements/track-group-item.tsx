import type { DecorTrack } from "@tinsl/shared";
import type { DragEvent } from "react";
import styles from "../elements-card.module.css";
import type { DropPosition } from "../state/layer-ops.js";
import {
  ICON_SIZE,
  IconArrowDown,
  IconArrowUp,
  IconBulb,
  IconDuplicate,
  IconEye,
  IconEyeOff,
  IconIcicle,
  IconPlus,
  IconSnowCap,
  IconTinsel,
  IconTrash,
} from "../ui/icons.js";
import { Popover, popoverStyles } from "../ui/popover.js";
import { EffectRow } from "./effect-row.js";
import { TrackIcon } from "./track-icon.js";

export type TrackDropHint = DropPosition | "inside" | null;

export interface TrackGroupItemProps {
  track: DecorTrack;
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
  onDuplicateTrack: (trackId: string) => void;
  onDeleteTrack: (trackId: string) => void;
  onAddEffect: (trackId: string, kind: "lights" | "tinsel" | "cap" | "icicles") => void;
  onSelectEffect: (trackId: string, effectId: string, multi: boolean) => void;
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

function resolveDropPos(e: DragEvent<HTMLElement>): DropPosition {
  const rect = e.currentTarget.getBoundingClientRect();
  return e.clientY < rect.top + rect.height / 2 ? "before" : "after";
}

export function TrackGroupItem({
  track,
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
  onDuplicateTrack,
  onDeleteTrack,
  onAddEffect,
  onSelectEffect,
  onToggleEffectVisible,
  onDuplicateEffect,
  onDeleteEffect,
}: TrackGroupItemProps) {
  const hidden = track.visible === false;
  const label = track.name || (track.kind === "edges" ? "Frame" : "Line");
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
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        onDragOver(resolveDropPos(e));
      }}
      onDragEnd={onDragEnd}
      onDrop={(e) => {
        e.preventDefault();
        onDrop(resolveDropPos(e));
      }}
    >
      <div className={rowCls}>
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
        >
          <TrackIcon track={track} />
          <span className={styles.rowName}>{label}</span>
        </button>

        <div className={styles.rowActions}>
          {canMoveUp ? (
            <button
              type="button"
              className={styles.miniBtn}
              title="Bring forward (])"
              onClick={() => onMoveTrack(track.id, "up")}
            >
              <IconArrowUp size={ICON_SIZE.xs} />
            </button>
          ) : null}
          {canMoveDown ? (
            <button
              type="button"
              className={styles.miniBtn}
              title="Send backward ([)"
              onClick={() => onMoveTrack(track.id, "down")}
            >
              <IconArrowDown size={ICON_SIZE.xs} />
            </button>
          ) : null}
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
          <button
            type="button"
            className={styles.miniBtn}
            title="Duplicate element"
            onClick={() => onDuplicateTrack(track.id)}
          >
            <IconDuplicate size={ICON_SIZE.xs} />
          </button>
          <button
            type="button"
            className={`${styles.miniBtn} ${styles.miniBtnDanger}`}
            title="Delete element"
            onClick={() => onDeleteTrack(track.id)}
          >
            <IconTrash size={ICON_SIZE.xs} />
          </button>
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
