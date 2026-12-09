import type { DecorGroup, DecorTrack, StageSize } from "@tinsl/shared";
import type { TrackPatchEntry } from "../stage/handles-overlay.js";
import { Card } from "../ui/card.js";
import {
  ICON_SIZE,
  IconCircle,
  IconFolder,
  IconFrame,
  IconLayers,
  IconLine,
  IconPlus,
} from "../ui/icons.js";
import { InlineRename } from "../ui/inline-rename.js";
import styles from "./inspectors.module.css";
import { TrackTransformCard } from "./track-transform-card.js";

export interface GroupInspectorProps {
  group: DecorGroup;
  tracks: readonly DecorTrack[];
  size: StageSize;
  onRenameGroup: (groupId: string, name: string) => void;
  onSelectGroupLines: (groupId: string) => void;
  onAddPresetToGroup: (groupId: string, preset: "line" | "frame" | "circle") => void;
  onBatchUpdateTracks: (updates: readonly TrackPatchEntry[], record?: boolean) => void;
}

const ELEMENT_PRESETS = [
  ["line", "Line", <IconLine key="l" size={ICON_SIZE.sm} />],
  ["frame", "Frame", <IconFrame key="f" size={ICON_SIZE.sm} />],
  ["circle", "Circle", <IconCircle key="c" size={ICON_SIZE.sm} />],
] as const;

export function GroupInspector({
  group,
  tracks,
  size,
  onRenameGroup,
  onSelectGroupLines,
  onAddPresetToGroup,
  onBatchUpdateTracks,
}: GroupInspectorProps) {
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
          <button
            type="button"
            className={styles.smallBtn}
            title="Select all lines in this group"
            onClick={() => onSelectGroupLines(group.id)}
          >
            <IconLayers size={ICON_SIZE.xs} />
            <span>Select lines</span>
          </button>
        </div>
      </div>

      <div className={styles.inspectorBody}>
        <TrackTransformCard tracks={tracks} size={size} onBatchUpdateTracks={onBatchUpdateTracks} />

        <Card title="Add Element" icon={<IconPlus size={ICON_SIZE.sm} />}>
          <div className={styles.presetGrid}>
            {ELEMENT_PRESETS.map(([preset, label, icon]) => (
              <button
                key={preset}
                type="button"
                className={styles.presetBtn}
                onClick={() => onAddPresetToGroup(group.id, preset)}
              >
                {icon}
                <span>{label}</span>
              </button>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
