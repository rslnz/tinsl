import type { DecorTrack, WidgetKind } from "@tinsl/shared";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { type TrackDropHint, TrackGroupItem } from "./elements/track-group-item.js";
import styles from "./elements-card.module.css";
import type { DropPosition } from "./state/layer-ops.js";
import {
  loadElementsCollapsed,
  loadElementsHeight,
  saveElementsCollapsed,
  saveElementsHeight,
} from "./state/ui-prefs.js";
import { DisclosureChevron } from "./ui/disclosure-chevron.js";
import { IconButton } from "./ui/icon-button.js";
import { ICON_SIZE, IconCloudSnow, IconLayers, IconPlus } from "./ui/icons.js";

export interface ElementsCardProps {
  activeTab: WidgetKind;
  tracks: readonly DecorTrack[];
  selectedTrackIds: readonly string[];
  onSelectTrack: (trackId: string, multi: boolean) => void;
  onAddTrack: (preset: "line") => void;
  onToggleTrackVisible: (trackId: string, visible: boolean) => void;
  onRenameTrack: (trackId: string, name: string) => void;
  onDuplicateTrack: (trackId: string) => void;
  onDeleteTrack: (trackId: string) => void;
  onReorderTracks: (fromId: string, toId: string, position: DropPosition) => void;
  onMoveTrack: (trackId: string, direction: "up" | "down") => void;
}

type DropTarget = { trackId: string; pos: TrackDropHint } | null;

export function ElementsCard(props: ElementsCardProps) {
  const { activeTab, tracks, selectedTrackIds, onAddTrack, onReorderTracks } = props;
  const [collapsed, setCollapsed] = useState(loadElementsCollapsed);
  const [listHeight, setListHeight] = useState(() => loadElementsHeight(220));
  const [dragTrackId, setDragTrackId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const resizeRef = useRef<{ pointerId: number; startY: number; startH: number } | null>(null);

  const selTracks = new Set(selectedTrackIds);
  // Display front-most rendered track at top of list (reverse z-order)
  const reversedTracks = [...tracks].reverse();

  // Keep the selected element visible inside the scrollable Elements list
  useEffect(() => {
    if (collapsed || !selectedTrackIds[0]) return;
    const selector = `[data-track-id="${CSS.escape(selectedTrackIds[0])}"]`;
    const raf = requestAnimationFrame(() => {
      const el = listRef.current?.querySelector(selector);
      el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
    return () => cancelAnimationFrame(raf);
  }, [collapsed, selectedTrackIds]);

  const setElementsCollapsed = (next: boolean) => {
    setCollapsed(next);
    saveElementsCollapsed(next);
  };

  const onResizeDown = (e: PointerEvent<HTMLHRElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeRef.current = { pointerId: e.pointerId, startY: e.clientY, startH: listHeight };
  };

  const onResizeMove = (e: PointerEvent<HTMLHRElement>) => {
    const r = resizeRef.current;
    if (!r || r.pointerId !== e.pointerId) return;
    setListHeight(Math.max(72, Math.min(480, r.startH + (e.clientY - r.startY))));
  };

  const onResizeUp = (e: PointerEvent<HTMLHRElement>) => {
    if (resizeRef.current?.pointerId === e.pointerId) {
      resizeRef.current = null;
      saveElementsHeight(listHeight);
    }
  };

  const clearDrag = () => {
    setDragTrackId(null);
    setDropTarget(null);
  };

  const resolveTrackDropPos = (fromId: string, toId: string): DropPosition => {
    const fromIdx = reversedTracks.findIndex((t) => t.id === fromId);
    const toIdx = reversedTracks.findIndex((t) => t.id === toId);
    return fromIdx < toIdx ? "after" : "before";
  };

  const handleDragOverTrack = (targetTrackId: string) => {
    if (!dragTrackId || dragTrackId === targetTrackId) {
      setDropTarget(null);
      return;
    }

    setDropTarget({
      trackId: targetTrackId,
      pos: resolveTrackDropPos(dragTrackId, targetTrackId),
    });
  };

  const handleDropOnTrack = (targetTrackId: string) => {
    if (dragTrackId && dragTrackId !== targetTrackId) {
      onReorderTracks(dragTrackId, targetTrackId, resolveTrackDropPos(dragTrackId, targetTrackId));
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
          onClick={() => setElementsCollapsed(!collapsed)}
        >
          <DisclosureChevron open={!collapsed} />
          <IconLayers size={ICON_SIZE.sm} />
          <span>Elements</span>
        </button>

        {activeTab === "decor" ? (
          <div className={styles.headerActions}>
            <IconButton
              title="Add line"
              onClick={() => {
                onAddTrack("line");
                setElementsCollapsed(false);
              }}
            >
              <IconPlus size={ICON_SIZE.sm} />
            </IconButton>
          </div>
        ) : null}
      </div>

      {!collapsed ? (
        <>
          <ul
            ref={listRef}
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
              reversedTracks.map((track, revIdx) => (
                <TrackGroupItem
                  key={track.id}
                  track={track}
                  selected={selTracks.has(track.id)}
                  isDraggingTrack={dragTrackId === track.id}
                  trackDropHint={dropTarget?.trackId === track.id ? dropTarget.pos : null}
                  canMoveUp={revIdx > 0}
                  canMoveDown={revIdx < reversedTracks.length - 1}
                  onDragStart={() => setDragTrackId(track.id)}
                  onDragOver={() => handleDragOverTrack(track.id)}
                  onDragEnd={clearDrag}
                  onDrop={() => handleDropOnTrack(track.id)}
                  onSelectTrack={props.onSelectTrack}
                  onMoveTrack={props.onMoveTrack}
                  onToggleTrackVisible={props.onToggleTrackVisible}
                  onRenameTrack={props.onRenameTrack}
                  onDuplicateTrack={props.onDuplicateTrack}
                  onDeleteTrack={props.onDeleteTrack}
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
