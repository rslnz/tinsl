import type { DecorGroup, DecorTrack, StageSize } from "@tinsl/shared";
import type { TrackPatchEntry } from "../stage/handles-overlay.js";
import { ICON_SIZE, IconFolder, IconLayers, IconPlus } from "../ui/icons.js";
import { InlineRename } from "../ui/inline-rename.js";
import {
  ActiveEffectPanel,
  type EffectsStackProps,
  EmptyAddEffectCard,
  InspectorTabBar,
  useInspectorTabs,
} from "./effects-stack.js";
import styles from "./inspectors.module.css";
import { TrackTransformCard } from "./track-transform-card.js";

export interface GroupInspectorProps {
  group: DecorGroup;
  tracks: readonly DecorTrack[];
  size: StageSize;
  effectsProps: Omit<EffectsStackProps, "tracks">;
  onRenameGroup: (groupId: string, name: string) => void;
  onSelectGroupLines: (groupId: string) => void;
  onAddLineToGroup: (groupId: string) => void;
  onBatchUpdateTracks: (updates: readonly TrackPatchEntry[], record?: boolean) => void;
}

export function GroupInspector({
  group,
  tracks,
  size,
  effectsProps,
  onRenameGroup,
  onSelectGroupLines,
  onAddLineToGroup,
  onBatchUpdateTracks,
}: GroupInspectorProps) {
  const { slots, activeTab, setActiveTab, activeSlot, activeSlotIndex } = useInspectorTabs(tracks);

  return (
    <div className={styles.inspectorLayout}>
      <div className={styles.inspectorHeader}>
        <div className={styles.inspectorTitleRow}>
          <div className={styles.inspectorTitle}>
            <IconFolder size={ICON_SIZE.sm} />
            <InlineRename
              value={group.name}
              placeholder="Group"
              onCommit={(name) => onRenameGroup(group.id, name)}
              ariaLabel="Group name"
            />
          </div>
          <div className={styles.headerActions}>
            <button
              type="button"
              className={styles.smallBtn}
              title="Add line to this group"
              onClick={() => onAddLineToGroup(group.id)}
            >
              <IconPlus size={ICON_SIZE.sm} />
              <span>Line</span>
            </button>
            <button
              type="button"
              className={styles.smallBtn}
              title="Select all lines in this group"
              onClick={() => onSelectGroupLines(group.id)}
            >
              <IconLayers size={ICON_SIZE.sm} />
              <span>Lines</span>
            </button>
          </div>
        </div>

        <InspectorTabBar
          geometryLabel="Transform"
          totalLines={tracks.length}
          slots={slots}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onAddEffect={effectsProps.onAddEffect}
        />
      </div>

      <div className={styles.inspectorBody}>
        {activeSlot ? (
          <ActiveEffectPanel
            key={activeSlot.key}
            slot={activeSlot}
            slotIndex={activeSlotIndex}
            slotCount={slots.length}
            totalLines={tracks.length}
            {...effectsProps}
          />
        ) : (
          <>
            <TrackTransformCard
              tracks={tracks}
              size={size}
              onBatchUpdateTracks={onBatchUpdateTracks}
            />
            {slots.length === 0 ? (
              <EmptyAddEffectCard onAddEffect={effectsProps.onAddEffect} />
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
