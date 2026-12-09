import type { DecorTrack, WidgetKind } from "@tinsl/shared";
import { type PointerEvent, useRef, useState } from "react";
import { effectLabel } from "./elements/effect-icon.js";
import { type TrackDropHint, TrackGroupItem } from "./elements/track-group-item.js";
import styles from "./elements-card.module.css";
import type { DropPosition } from "./state/layer-ops.js";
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
  onReorderTracks: (fromId: string, toId: string, position: DropPosition) => void;
  onMoveTrack: (trackId: string, direction: "up" | "down") => void;
  onMoveEffect: (
    fromTrackId: string,
    effectId: string,
    toTrackId: string,
    targetEffectId?: string,
    position?: DropPosition,
  ) => void;
  onMoveEffectOrder: (trackId: string, effectId: string, direction: "up" | "down") => void;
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

type DragItem =
  | { kind: "track"; trackId: string }
  | { kind: "effect"; trackId: string; effectId: string }
  | null;

type DropTarget =
  | { kind: "track"; trackId: string; pos: TrackDropHint }
  | { kind: "effect"; trackId: string; effectId: string; pos: DropPosition }
  | null;

function resolveBreadcrumb(
  activeTab: WidgetKind,
  tracks: readonly DecorTrack[],
  selectedTrackIds: readonly string[],
  selectedEffectIds: readonly string[],
): string {
  if (activeTab === "snow") return "Atmosphere";
  if (selectedEffectIds.length > 1) return `Effects · ${selectedEffectIds.length}`;
  if (selectedEffectIds.length === 0 && selectedTrackIds.length > 1) {
    return `Lines · ${selectedTrackIds.length}`;
  }
  const track = tracks.find((t) => selectedTrackIds.includes(t.id));
  if (!track) return "Elements";
  const trackName = track.name || (track.kind === "edges" ? "Frame" : "Line");
  const eff = track.effects.find((e) => selectedEffectIds.includes(e.id));
  return eff ? `${trackName} › ${effectLabel(eff)}` : trackName;
}

function resolveTrackDropHints(dropTarget: DropTarget, trackId: string) {
  const trackDropHint =
    dropTarget?.kind === "track" && dropTarget.trackId === trackId ? dropTarget.pos : null;
  const effectDropHint =
    dropTarget?.kind === "effect" && dropTarget.trackId === trackId
      ? { effectId: dropTarget.effectId, pos: dropTarget.pos }
      : null;
  return { trackDropHint, effectDropHint };
}

export function ElementsCard(props: ElementsCardProps) {
  const {
    activeTab,
    tracks,
    selectedTrackIds,
    selectedEffectIds,
    onAddTrack,
    onReorderTracks,
    onMoveEffect,
  } = props;
  const [collapsed, setCollapsed] = useState(false);
  const [listHeight, setListHeight] = useState(148);
  const [dragItem, setDragItem] = useState<DragItem>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget>(null);
  const resizeRef = useRef<{ pointerId: number; startY: number; startH: number } | null>(null);

  const breadcrumb = resolveBreadcrumb(activeTab, tracks, selectedTrackIds, selectedEffectIds);
  const selTracks = new Set(selectedTrackIds);
  const selEffects = new Set(selectedEffectIds);
  // Display front-most rendered track at top of list (reverse z-order)
  const reversedTracks = [...tracks].reverse();

  const onResizeDown = (e: PointerEvent<HTMLHRElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeRef.current = { pointerId: e.pointerId, startY: e.clientY, startH: listHeight };
  };

  const onResizeMove = (e: PointerEvent<HTMLHRElement>) => {
    const r = resizeRef.current;
    if (!r || r.pointerId !== e.pointerId) return;
    setListHeight(Math.max(72, Math.min(380, r.startH + (e.clientY - r.startY))));
  };

  const onResizeUp = (e: PointerEvent<HTMLHRElement>) => {
    if (resizeRef.current?.pointerId === e.pointerId) resizeRef.current = null;
  };

  const clearDrag = () => {
    setDragItem(null);
    setDropTarget(null);
  };

  const resolveTrackDropPos = (fromId: string, toId: string): DropPosition => {
    const fromIdx = reversedTracks.findIndex((t) => t.id === fromId);
    const toIdx = reversedTracks.findIndex((t) => t.id === toId);
    return fromIdx < toIdx ? "after" : "before";
  };

  const resolveEffectDropPos = (
    fromTrackId: string,
    fromEffectId: string,
    toTrackId: string,
    toEffectId: string,
  ): DropPosition => {
    if (fromTrackId !== toTrackId) return "before";
    const tr = tracks.find((t) => t.id === toTrackId);
    if (!tr) return "before";
    const rev = [...tr.effects].reverse();
    const fromIdx = rev.findIndex((e) => e.id === fromEffectId);
    const toIdx = rev.findIndex((e) => e.id === toEffectId);
    return fromIdx < toIdx ? "after" : "before";
  };

  const handleDragOverTrack = (targetTrackId: string) => {
    if (!dragItem) return;
    if (dragItem.kind === "track") {
      if (dragItem.trackId === targetTrackId) {
        setDropTarget(null);
        return;
      }
      setDropTarget({
        kind: "track",
        trackId: targetTrackId,
        pos: resolveTrackDropPos(dragItem.trackId, targetTrackId),
      });
    } else {
      setDropTarget({ kind: "track", trackId: targetTrackId, pos: "inside" });
    }
  };

  const handleDragOverEffect = (targetTrackId: string, targetEffectId: string) => {
    if (dragItem?.kind !== "effect" || dragItem.effectId === targetEffectId) {
      setDropTarget(null);
      return;
    }
    const pos = resolveEffectDropPos(
      dragItem.trackId,
      dragItem.effectId,
      targetTrackId,
      targetEffectId,
    );
    setDropTarget({ kind: "effect", trackId: targetTrackId, effectId: targetEffectId, pos });
  };

  const handleDropOnTrack = (targetTrackId: string) => {
    if (!dragItem) return;
    if (dragItem.kind === "track" && dragItem.trackId !== targetTrackId) {
      onReorderTracks(
        dragItem.trackId,
        targetTrackId,
        resolveTrackDropPos(dragItem.trackId, targetTrackId),
      );
    } else if (dragItem.kind === "effect") {
      onMoveEffect(dragItem.trackId, dragItem.effectId, targetTrackId);
    }
    clearDrag();
  };

  const handleDropOnEffect = (targetTrackId: string, targetEffectId: string) => {
    if (dragItem?.kind === "effect" && dragItem.effectId !== targetEffectId) {
      const pos = resolveEffectDropPos(
        dragItem.trackId,
        dragItem.effectId,
        targetTrackId,
        targetEffectId,
      );
      onMoveEffect(dragItem.trackId, dragItem.effectId, targetTrackId, targetEffectId, pos);
    }
    clearDrag();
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
          <ul
            className={styles.list}
            style={{ height: listHeight }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setDropTarget(null);
              }
            }}
          >
            {activeTab === "snow" ? (
              <li className={`${styles.row} ${styles.rowActive}`}>
                <div className={styles.rowMain}>
                  <IconCloudSnow size={ICON_SIZE.sm} />
                  <span className={styles.rowName}>Particles Layer</span>
                </div>
              </li>
            ) : (
              reversedTracks.map((track, revIdx) => {
                const { trackDropHint, effectDropHint } = resolveTrackDropHints(
                  dropTarget,
                  track.id,
                );
                return (
                  <TrackGroupItem
                    key={track.id}
                    track={track}
                    selected={selTracks.has(track.id) && selEffects.size === 0}
                    selEffects={selEffects}
                    isDraggingTrack={dragItem?.kind === "track" && dragItem.trackId === track.id}
                    trackDropHint={trackDropHint}
                    draggingEffectId={dragItem?.kind === "effect" ? dragItem.effectId : null}
                    effectDropHint={effectDropHint}
                    canMoveUp={revIdx > 0}
                    canMoveDown={revIdx < reversedTracks.length - 1}
                    onDragStart={() => setDragItem({ kind: "track", trackId: track.id })}
                    onDragOver={() => handleDragOverTrack(track.id)}
                    onDragEnd={clearDrag}
                    onDrop={() => handleDropOnTrack(track.id)}
                    onDragEffectStart={(effectId) =>
                      setDragItem({ kind: "effect", trackId: track.id, effectId })
                    }
                    onDragEffectOver={(effectId) => handleDragOverEffect(track.id, effectId)}
                    onDropEffect={(targetEffectId) => handleDropOnEffect(track.id, targetEffectId)}
                    onSelectTrack={props.onSelectTrack}
                    onMoveTrack={props.onMoveTrack}
                    onMoveEffectOrder={props.onMoveEffectOrder}
                    onToggleTrackVisible={props.onToggleTrackVisible}
                    onDuplicateTrack={props.onDuplicateTrack}
                    onDeleteTrack={props.onDeleteTrack}
                    onAddEffect={props.onAddEffect}
                    onSelectEffect={props.onSelectEffect}
                    onToggleEffectVisible={props.onToggleEffectVisible}
                    onDuplicateEffect={props.onDuplicateEffect}
                    onDeleteEffect={props.onDeleteEffect}
                  />
                );
              })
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
