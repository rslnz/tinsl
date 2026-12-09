import type { DecorTrack, WidgetKind } from "@tinsl/shared";
import { type PointerEvent, useRef, useState } from "react";
import { effectLabel } from "./elements/effect-icon.js";
import { TrackGroupItem } from "./elements/track-group-item.js";
import styles from "./elements-card.module.css";
import { DisclosureChevron } from "./ui/disclosure-chevron.js";
import { IconButton } from "./ui/icon-button.js";
import {
  ICON_SIZE,
  IconCircle,
  IconCloudSnow,
  IconFrame,
  IconLayers,
  IconLine,
  IconPlus,
} from "./ui/icons.js";
import { Popover, popoverStyles } from "./ui/popover.js";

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

const ADD_TRACK_ITEMS = [
  ["line", "Line", <IconLine key="l" size={ICON_SIZE.sm} />],
  ["frame", "Frame", <IconFrame key="f" size={ICON_SIZE.sm} />],
  ["circle", "Circle", <IconCircle key="c" size={ICON_SIZE.sm} />],
] as const;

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
          <DisclosureChevron open={!collapsed} />
          <IconLayers size={ICON_SIZE.sm} />
          <span className={collapsed ? styles.breadcrumb : undefined}>
            {collapsed ? breadcrumb : "Elements"}
          </span>
        </button>

        {activeTab === "decor" ? (
          <Popover
            trigger={
              <IconButton title="Add element">
                <IconPlus size={ICON_SIZE.sm} />
              </IconButton>
            }
          >
            {(close) => (
              <>
                {ADD_TRACK_ITEMS.map(([preset, label, icon]) => (
                  <button
                    key={preset}
                    type="button"
                    className={popoverStyles.item}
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
                  <IconCloudSnow size={ICON_SIZE.sm} />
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
