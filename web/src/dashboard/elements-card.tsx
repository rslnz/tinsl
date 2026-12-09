import type { DecorEffect, DecorTrack, WidgetKind } from "@tinsl/shared";
import { type PointerEvent, useRef, useState } from "react";
import styles from "./elements-card.module.css";
import { controlStyles, IconButton, Popover } from "./ui/controls.js";
import {
  IconBulb,
  IconChevronDown,
  IconChevronRight,
  IconCircle,
  IconCloudSnow,
  IconDuplicate,
  IconEye,
  IconEyeOff,
  IconFrame,
  IconIcicle,
  IconLayers,
  IconLine,
  IconPlus,
  IconSnowCap,
  IconTinsel,
  IconTrash,
} from "./ui/icons.js";

export interface ElementsCardProps {
  activeTab: WidgetKind;
  tracks: readonly DecorTrack[];
  selectedTrackIds: readonly string[];
  selectedEffectIds: readonly string[];
  onSelectTrack: (trackId: string, multi: boolean) => void;
  onSelectEffect: (trackId: string, effectId: string, multi: boolean) => void;
  onAddTrack: (preset: "line" | "frame" | "circle") => void;
  onToggleTrackVisible: (trackId: string, visible: boolean) => void;
  onDuplicateTrack: (trackId: string) => void;
  onDeleteTrack: (trackId: string) => void;
  onReorderTracks: (fromId: string, toId: string) => void;
  onAddEffect: (trackId: string, kind: "lights" | "tinsel" | "cap" | "icicles") => void;
  onToggleEffectVisible: (trackId: string, effectId: string) => void;
  onDuplicateEffect: (trackId: string, effectId: string) => void;
  onDeleteEffect: (trackId: string, effectId: string) => void;
}

function effectLabel(eff: DecorEffect): string {
  if (eff.type === "cap") return "Snow Cap";
  if (eff.type === "icicles") return "Icicles";
  if (eff.type === "tinsel" || eff.kind === "tinsel") return "Tinsel";
  return "Lights";
}

function EffectIcon({ eff }: { eff: DecorEffect }) {
  if (eff.type === "cap") return <IconSnowCap size={14} />;
  if (eff.type === "icicles") return <IconIcicle size={14} />;
  if (eff.type === "tinsel" || eff.kind === "tinsel") return <IconTinsel size={14} />;
  return <IconBulb size={14} />;
}

function TrackIcon({ track }: { track: DecorTrack }) {
  if (track.kind === "edges") return <IconFrame size={14} />;
  if (track.closed && track.smooth) return <IconCircle size={14} />;
  return <IconLine size={14} />;
}

function resolveBreadcrumb(
  activeTab: WidgetKind,
  tracks: readonly DecorTrack[],
  selectedTrackIds: readonly string[],
  selectedEffectIds: readonly string[],
): string {
  if (activeTab === "snow") return "Atmosphere";
  const track = tracks.find((t) => selectedTrackIds.includes(t.id));
  if (!track) return "Elements";
  const trackName = track.name || (track.kind === "edges" ? "Frame" : "Line");
  const eff = track.effects.find((e) => selectedEffectIds.includes(e.id));
  return eff ? `${trackName} › ${effectLabel(eff)}` : trackName;
}

function EffectRow({
  trackId,
  eff,
  selected,
  onSelect,
  onToggleVisible,
  onDuplicate,
  onDelete,
}: {
  trackId: string;
  eff: DecorEffect;
  selected: boolean;
  onSelect: (trackId: string, effectId: string, multi: boolean) => void;
  onToggleVisible: (trackId: string, effectId: string) => void;
  onDuplicate: (trackId: string, effectId: string) => void;
  onDelete: (trackId: string, effectId: string) => void;
}) {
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
    <div className={cls}>
      <button
        type="button"
        className={styles.rowMain}
        onClick={(e) => onSelect(trackId, eff.id, e.metaKey || e.ctrlKey)}
      >
        <EffectIcon eff={eff} />
        <span className={styles.rowName}>{effectLabel(eff)}</span>
      </button>

      <div className={styles.rowActions}>
        <button
          type="button"
          className={styles.miniBtn}
          title={hidden ? "Show effect" : "Hide effect"}
          onClick={() => onToggleVisible(trackId, eff.id)}
        >
          {hidden ? <IconEyeOff size={13} /> : <IconEye size={13} />}
        </button>
        <button
          type="button"
          className={styles.miniBtn}
          title="Duplicate effect"
          onClick={() => onDuplicate(trackId, eff.id)}
        >
          <IconDuplicate size={13} />
        </button>
        <button
          type="button"
          className={`${styles.miniBtn} ${styles.miniBtnDanger}`}
          title="Delete effect"
          onClick={() => onDelete(trackId, eff.id)}
        >
          <IconTrash size={13} />
        </button>
      </div>
    </div>
  );
}

function TrackGroupItem({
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
}: {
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
}) {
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
                <IconPlus size={13} />
              </span>
            }
          >
            {(close) => (
              <>
                {(
                  [
                    ["lights", "Lights", <IconBulb key="b" size={14} />],
                    ["tinsel", "Tinsel", <IconTinsel key="t" size={14} />],
                    ["cap", "Snow Cap", <IconSnowCap key="c" size={14} />],
                    ["icicles", "Icicles", <IconIcicle key="i" size={14} />],
                  ] as const
                ).map(([kind, label, icon]) => (
                  <button
                    key={kind}
                    type="button"
                    className={controlStyles.popoverItem}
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
            {hidden ? <IconEyeOff size={13} /> : <IconEye size={13} />}
          </button>
          <button
            type="button"
            className={styles.miniBtn}
            title="Duplicate element"
            onClick={() => onDuplicateTrack(track.id)}
          >
            <IconDuplicate size={13} />
          </button>
          <button
            type="button"
            className={`${styles.miniBtn} ${styles.miniBtnDanger}`}
            title="Delete element"
            onClick={() => onDeleteTrack(track.id)}
          >
            <IconTrash size={13} />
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

export function ElementsCard(props: ElementsCardProps) {
  const { activeTab, tracks, selectedTrackIds, selectedEffectIds, onAddTrack, onReorderTracks } =
    props;
  const [collapsed, setCollapsed] = useState(false);
  const [listHeight, setListHeight] = useState(148);
  const [dragTrackId, setDragTrackId] = useState<string | null>(null);
  const resizeRef = useRef<{ pointerId: number; startY: number; startH: number } | null>(null);

  const breadcrumb = resolveBreadcrumb(activeTab, tracks, selectedTrackIds, selectedEffectIds);
  const selTracks = new Set(selectedTrackIds);
  const selEffects = new Set(selectedEffectIds);

  const onResizeDown = (e: PointerEvent<HTMLHRElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeRef.current = { pointerId: e.pointerId, startY: e.clientY, startH: listHeight };
  };

  const onResizeMove = (e: PointerEvent<HTMLHRElement>) => {
    const r = resizeRef.current;
    if (!r || r.pointerId !== e.pointerId) return;
    setListHeight(Math.max(76, Math.min(340, r.startH + (e.clientY - r.startY))));
  };

  const onResizeUp = (e: PointerEvent<HTMLHRElement>) => {
    if (resizeRef.current?.pointerId === e.pointerId) resizeRef.current = null;
  };

  return (
    <section className={styles.card}>
      <div className={styles.header}>
        <button
          type="button"
          className={styles.collapseBtn}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((prev) => !prev)}
        >
          {collapsed ? <IconChevronRight size={14} /> : <IconChevronDown size={14} />}
          <IconLayers size={14} />
          <span className={collapsed ? styles.breadcrumb : undefined}>
            {collapsed ? breadcrumb : "Elements"}
          </span>
        </button>

        {activeTab === "decor" ? (
          <Popover
            trigger={
              <IconButton title="Add element">
                <IconPlus size={15} />
              </IconButton>
            }
          >
            {(close) => (
              <>
                {(
                  [
                    ["line", "Line", <IconLine key="l" size={15} />],
                    ["frame", "Frame", <IconFrame key="f" size={15} />],
                    ["circle", "Circle", <IconCircle key="c" size={15} />],
                  ] as const
                ).map(([preset, label, icon]) => (
                  <button
                    key={preset}
                    type="button"
                    className={controlStyles.popoverItem}
                    onClick={() => {
                      onAddTrack(preset);
                      setCollapsed(false);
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
        ) : null}
      </div>

      {!collapsed ? (
        <>
          <ul className={styles.list} style={{ maxHeight: listHeight }}>
            {activeTab === "snow" ? (
              <li className={`${styles.row} ${styles.rowActive}`}>
                <div className={styles.rowMain}>
                  <IconCloudSnow size={15} />
                  <span className={styles.rowName}>Particles Layer</span>
                </div>
              </li>
            ) : (
              tracks.map((track) => (
                <TrackGroupItem
                  key={track.id}
                  track={track}
                  selected={selTracks.has(track.id) && selEffects.size === 0}
                  selEffects={selEffects}
                  onDragStart={() => setDragTrackId(track.id)}
                  onDrop={() => {
                    if (dragTrackId && dragTrackId !== track.id) {
                      onReorderTracks(dragTrackId, track.id);
                    }
                    setDragTrackId(null);
                  }}
                  onSelectTrack={props.onSelectTrack}
                  onToggleTrackVisible={props.onToggleTrackVisible}
                  onDuplicateTrack={props.onDuplicateTrack}
                  onDeleteTrack={props.onDeleteTrack}
                  onAddEffect={props.onAddEffect}
                  onSelectEffect={props.onSelectEffect}
                  onToggleEffectVisible={props.onToggleEffectVisible}
                  onDuplicateEffect={props.onDuplicateEffect}
                  onDeleteEffect={props.onDeleteEffect}
                />
              ))
            )}
          </ul>

          <hr
            aria-label="Resize elements list"
            className={styles.resizeHandle}
            onPointerDown={onResizeDown}
            onPointerMove={onResizeMove}
            onPointerUp={onResizeUp}
            onPointerCancel={onResizeUp}
          />
        </>
      ) : null}
    </section>
  );
}
