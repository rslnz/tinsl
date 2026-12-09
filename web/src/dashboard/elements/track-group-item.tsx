import type { DecorTrack } from "@tinsl/shared";
import styles from "../elements-card.module.css";
import {
  ICON_SIZE,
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

export interface TrackGroupItemProps {
  track: DecorTrack;
  selected: boolean;
  selEffects: ReadonlySet<string>;
  onDragStart: () => void;
  onDrop: () => void;
  onSelectTrack: (trackId: string, multi: boolean) => void;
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

export function TrackGroupItem({
  track,
  selected,
  selEffects,
  onDragStart,
  onDrop,
  onSelectTrack,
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
  const rowCls = [styles.row, selected ? styles.rowActive : "", hidden ? styles.rowHidden : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <li
      className={styles.trackGroup}
      draggable
      onDragStart={onDragStart}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
    >
      <div className={rowCls}>
        <button
          type="button"
          className={styles.rowMain}
          onClick={(e) => onSelectTrack(track.id, e.metaKey || e.ctrlKey)}
        >
          <TrackIcon track={track} />
          <span className={styles.rowName}>
            {track.name || (track.kind === "edges" ? "Frame" : "Line")}
          </span>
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
                {ADD_EFFECT_ITEMS.map(([kind, label, icon]) => (
                  <button
                    key={kind}
                    type="button"
                    className={popoverStyles.item}
                    onClick={() => {
                      onAddEffect(track.id, kind);
                      close();
                    }}
                  >
                    <span>{label}</span>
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

      {track.effects.map((eff) => (
        <EffectRow
          key={eff.id}
          trackId={track.id}
          eff={eff}
          selected={selEffects.has(eff.id)}
          onSelect={onSelectEffect}
          onToggleVisible={onToggleEffectVisible}
          onDuplicate={onDuplicateEffect}
          onDelete={onDeleteEffect}
        />
      ))}
    </li>
  );
}
