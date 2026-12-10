import { useEffect, useRef, useState } from "react";
import type { CanvasLayer } from "../shared/index.js";
import { AddElementMenu, type ElementKind } from "./elements/add-element-menu.js";
import { LayerItem, type TrackDropHint } from "./elements/layer-item.js";
import styles from "./elements-card.module.css";
import { scrollListItem } from "./scroll-list-item.js";
import { SidebarSectionHeader } from "./sidebar-section-header.js";
import type { DropPosition } from "./state/layer-ops.js";
import { loadElementsCollapsed, saveElementsCollapsed } from "./state/ui-prefs.js";
import listStyles from "./ui/list.module.css";

export interface ElementsCardProps {
  layers: readonly CanvasLayer[];
  selectedLayerIds: readonly string[];
  onSelectTrack: (trackId: string, multi: boolean) => void;
  onAddElement: (kind: ElementKind) => void;
  onToggleTrackVisible: (trackId: string, visible: boolean) => void;
  onRenameTrack: (trackId: string, name: string) => void;
  onDuplicateTrack: (trackId: string) => void;
  onDeleteTrack: (trackId: string) => void;
  onReorderTracks: (fromId: string, toId: string, position: DropPosition) => void;
  onMoveTrack: (trackId: string, direction: "up" | "down") => void;
}

type DropTarget = { trackId: string; pos: TrackDropHint } | null;

export function ElementsCard(props: ElementsCardProps) {
  const { layers, selectedLayerIds, onAddElement, onReorderTracks } = props;
  const [collapsed, setCollapsed] = useState(loadElementsCollapsed);
  const [dragTrackId, setDragTrackId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  const selTracks = new Set(selectedLayerIds);
  // Display front-most rendered track at top of list (reverse z-order)
  const reversedTracks = [...layers].reverse();

  // Keep the selected element visible inside the scrollable Elements list
  useEffect(() => {
    if (collapsed || !selectedLayerIds[0]) return;
    const selector = `[data-track-id="${CSS.escape(selectedLayerIds[0])}"]`;
    const raf = requestAnimationFrame(() => {
      const list = listRef.current;
      const item = list?.querySelector(selector);
      if (list && item) scrollListItem(list, item);
    });
    return () => cancelAnimationFrame(raf);
  }, [collapsed, selectedLayerIds]);

  const setElementsCollapsed = (next: boolean) => {
    setCollapsed(next);
    saveElementsCollapsed(next);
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
    <section className={styles.card} data-expanded={!collapsed}>
      <SidebarSectionHeader
        title="Elements"
        expanded={!collapsed}
        onToggle={() => setElementsCollapsed(!collapsed)}
        contentId="elements-list"
      >
        <AddElementMenu
          compact
          onAdd={(kind) => {
            onAddElement(kind);
            setElementsCollapsed(false);
          }}
        />
      </SidebarSectionHeader>

      {!collapsed ? (
        <ul
          id="elements-list"
          ref={listRef}
          className={`${styles.list} ${listStyles.scrollable}`}
          aria-label="Elements"
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setDropTarget(null);
            }
          }}
        >
          {reversedTracks.map((track, revIdx) => (
            <LayerItem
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
          ))}
        </ul>
      ) : null}
    </section>
  );
}
