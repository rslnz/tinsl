import type { DecorGroup, DecorTrack, WidgetKind } from "@tinsl/shared";
import { type PointerEvent, useRef, useState } from "react";
import { effectLabel } from "./elements/effect-icon.js";
import { GroupFolderItem } from "./elements/group-folder-item.js";
import { type TrackDropHint, TrackGroupItem } from "./elements/track-group-item.js";
import styles from "./elements-card.module.css";
import type { DropPosition } from "./state/layer-ops.js";
import {
  loadCollapsedGroups,
  loadElementsCollapsed,
  loadElementsHeight,
  saveCollapsedGroups,
  saveElementsCollapsed,
  saveElementsHeight,
} from "./state/ui-prefs.js";
import { DisclosureChevron } from "./ui/disclosure-chevron.js";
import { IconButton } from "./ui/icon-button.js";
import {
  ICON_SIZE,
  IconCircle,
  IconCloudSnow,
  IconFrame,
  IconGroup,
  IconLayers,
  IconLine,
  IconPlus,
  IconUngroup,
} from "./ui/icons.js";
import { Popover, popoverStyles } from "./ui/popover.js";

export interface ElementsCardProps {
  activeTab: WidgetKind;
  tracks: readonly DecorTrack[];
  groups: readonly DecorGroup[];
  selectedTrackIds: readonly string[];
  selectedEffectIds: readonly string[];
  onSelectTrack: (trackId: string, multi: boolean) => void;
  onSelectGroup: (groupId: string) => void;
  onSelectEffect: (trackId: string, effectId: string, multi: boolean) => void;
  onAddTrack: (preset: "line" | "frame" | "circle") => void;
  onGroupSelected: () => void;
  onUngroup: (groupId: string) => void;
  onAddTrackToGroup: (trackId: string, groupId: string) => void;
  onRemoveTrackFromGroup: (trackId: string) => void;
  onToggleGroupVisible: (groupId: string) => void;
  onRenameGroup: (groupId: string, name: string) => void;
  onDuplicateGroup: (groupId: string) => void;
  onDeleteGroup: (groupId: string) => void;
  onToggleTrackVisible: (trackId: string, visible: boolean) => void;
  onRenameTrack: (trackId: string, name: string) => void;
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
  onRenameEffect: (trackId: string, effectId: string, name: string) => void;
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
  | { kind: "group"; groupId: string }
  | { kind: "effect"; trackId: string; effectId: string; pos: DropPosition }
  | null;

type ElementEntry =
  | { kind: "group"; group: DecorGroup; tracks: DecorTrack[] }
  | { kind: "track"; track: DecorTrack };

function buildElementEntries(
  reversedTracks: readonly DecorTrack[],
  groups: readonly DecorGroup[],
): ElementEntry[] {
  const groupById = new Map(groups.map((g) => [g.id, g]));
  const emittedGroups = new Set<string>();
  const entries: ElementEntry[] = [];

  for (const track of reversedTracks) {
    const group = track.groupId ? groupById.get(track.groupId) : undefined;
    if (!group) {
      entries.push({ kind: "track", track });
      continue;
    }
    if (emittedGroups.has(group.id)) continue;
    emittedGroups.add(group.id);
    entries.push({
      kind: "group",
      group,
      tracks: reversedTracks.filter((t) => t.groupId === group.id),
    });
  }
  return entries;
}

function findSingleSelectedGroupId(
  tracks: readonly DecorTrack[],
  selectedTrackIds: readonly string[],
): string | null {
  if (selectedTrackIds.length === 0) return null;
  const selSet = new Set(selectedTrackIds);
  const selected = tracks.filter((t) => selSet.has(t.id));
  const firstGroupId = selected[0]?.groupId;
  if (!firstGroupId) return null;
  const allSameGroup = selected.every((t) => t.groupId === firstGroupId);
  if (!allSameGroup) return null;
  const groupSize = tracks.filter((t) => t.groupId === firstGroupId).length;
  return selected.length === groupSize ? firstGroupId : null;
}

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
    groups,
    selectedTrackIds,
    selectedEffectIds,
    onAddTrack,
    onAddTrackToGroup,
    onReorderTracks,
    onMoveEffect,
  } = props;
  const [collapsed, setCollapsed] = useState(loadElementsCollapsed);
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(loadCollapsedGroups);
  const [listHeight, setListHeight] = useState(() => loadElementsHeight(220));
  const [dragItem, setDragItem] = useState<DragItem>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget>(null);
  const resizeRef = useRef<{ pointerId: number; startY: number; startH: number } | null>(null);

  const breadcrumb = resolveBreadcrumb(activeTab, tracks, selectedTrackIds, selectedEffectIds);
  const selTracks = new Set(selectedTrackIds);
  const selEffects = new Set(selectedEffectIds);
  // Display front-most rendered track at top of list (reverse z-order)
  const reversedTracks = [...tracks].reverse();
  const entries = buildElementEntries(reversedTracks, groups);
  const singleGroupId = findSingleSelectedGroupId(tracks, selectedTrackIds);
  const canGroup = selectedTrackIds.length >= 2 && !singleGroupId;

  const setElementsCollapsed = (next: boolean) => {
    setCollapsed(next);
    saveElementsCollapsed(next);
  };

  const toggleGroupExpand = (groupId: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      saveCollapsedGroups(next);
      return next;
    });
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

  const handleDragOverGroup = (groupId: string) => {
    if (dragItem?.kind !== "track") return;
    setDropTarget({ kind: "group", groupId });
  };

  const handleDropOnGroup = (groupId: string) => {
    if (dragItem?.kind === "track") {
      onAddTrackToGroup(dragItem.trackId, groupId);
    }
    clearDrag();
  };

  const renderTrackItem = (track: DecorTrack) => {
    const revIdx = reversedTracks.findIndex((t) => t.id === track.id);
    const { trackDropHint, effectDropHint } = resolveTrackDropHints(dropTarget, track.id);
    return (
      <TrackGroupItem
        key={track.id}
        track={track}
        groups={groups}
        selected={selTracks.has(track.id) && selEffects.size === 0}
        selEffects={selEffects}
        isDraggingTrack={dragItem?.kind === "track" && dragItem.trackId === track.id}
        trackDropHint={trackDropHint}
        draggingEffectId={dragItem?.kind === "effect" ? dragItem.effectId : null}
        effectDropHint={effectDropHint}
        canMoveUp={revIdx > 0}
        canMoveDown={revIdx >= 0 && revIdx < reversedTracks.length - 1}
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
        onRenameTrack={props.onRenameTrack}
        onDuplicateTrack={props.onDuplicateTrack}
        onDeleteTrack={props.onDeleteTrack}
        onAddTrackToGroup={props.onAddTrackToGroup}
        onRemoveTrackFromGroup={props.onRemoveTrackFromGroup}
        onAddEffect={props.onAddEffect}
        onSelectEffect={props.onSelectEffect}
        onRenameEffect={props.onRenameEffect}
        onToggleEffectVisible={props.onToggleEffectVisible}
        onDuplicateEffect={props.onDuplicateEffect}
        onDeleteEffect={props.onDeleteEffect}
      />
    );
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
          <span className={collapsed ? styles.breadcrumb : undefined}>
            {collapsed ? breadcrumb : "Elements"}
          </span>
        </button>

        {activeTab === "decor" ? (
          <div className={styles.headerActions}>
            {canGroup ? (
              <IconButton title="Group selected (Ctrl/Cmd+G)" onClick={props.onGroupSelected}>
                <IconGroup size={ICON_SIZE.sm} />
              </IconButton>
            ) : singleGroupId ? (
              <IconButton
                title="Ungroup (Ctrl/Cmd+Shift+G)"
                onClick={() => props.onUngroup(singleGroupId)}
              >
                <IconUngroup size={ICON_SIZE.sm} />
              </IconButton>
            ) : null}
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
                        setElementsCollapsed(false);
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
          </div>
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
              entries.map((entry) => {
                if (entry.kind === "track") return renderTrackItem(entry.track);
                const { group, tracks: groupTracks } = entry;
                const isGroupSelected =
                  selEffects.size === 0 &&
                  groupTracks.length > 0 &&
                  groupTracks.every((t) => selTracks.has(t.id)) &&
                  selTracks.size === groupTracks.length;
                return (
                  <GroupFolderItem
                    key={group.id}
                    group={group}
                    tracks={groupTracks}
                    expanded={!collapsedGroups.has(group.id)}
                    selected={isGroupSelected}
                    dropInside={dropTarget?.kind === "group" && dropTarget.groupId === group.id}
                    onToggleExpand={() => toggleGroupExpand(group.id)}
                    onSelectGroup={() => props.onSelectGroup(group.id)}
                    onRenameGroup={(name) => props.onRenameGroup(group.id, name)}
                    onToggleVisible={() => props.onToggleGroupVisible(group.id)}
                    onDuplicateGroup={() => props.onDuplicateGroup(group.id)}
                    onUngroup={() => props.onUngroup(group.id)}
                    onDeleteGroup={() => props.onDeleteGroup(group.id)}
                    onDragOver={() => handleDragOverGroup(group.id)}
                    onDrop={() => handleDropOnGroup(group.id)}
                  >
                    {groupTracks.map(renderTrackItem)}
                  </GroupFolderItem>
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
