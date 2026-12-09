import type { DecorGroup, DecorTrack } from "@tinsl/shared";
import { type ReactNode, useState } from "react";
import styles from "../elements-card.module.css";
import { DisclosureChevron } from "../ui/disclosure-chevron.js";
import {
  ICON_SIZE,
  IconCircle,
  IconDuplicate,
  IconEdit,
  IconEye,
  IconEyeOff,
  IconFolder,
  IconFrame,
  IconLayers,
  IconLine,
  IconMore,
  IconPlus,
  IconTrash,
  IconUngroup,
} from "../ui/icons.js";
import { InlineRename } from "../ui/inline-rename.js";
import { Popover, popoverStyles } from "../ui/popover.js";

const ADD_PRESET_ITEMS = [
  ["line", "Line", <IconLine key="l" size={ICON_SIZE.sm} />],
  ["frame", "Frame", <IconFrame key="f" size={ICON_SIZE.sm} />],
  ["circle", "Circle", <IconCircle key="c" size={ICON_SIZE.sm} />],
] as const;

export interface GroupFolderItemProps {
  group: DecorGroup;
  tracks: readonly DecorTrack[];
  expanded: boolean;
  selected: boolean;
  dropInside: boolean;
  onToggleExpand: () => void;
  onSelectGroup: () => void;
  onSelectGroupLines: () => void;
  onAddPresetToGroup: (preset: "line" | "frame" | "circle") => void;
  onRenameGroup: (name: string) => void;
  onToggleVisible: () => void;
  onDuplicateGroup: () => void;
  onUngroup: () => void;
  onDeleteGroup: () => void;
  onDragOver: () => void;
  onDrop: () => void;
  children: ReactNode;
}

export function GroupFolderItem({
  group,
  tracks,
  expanded,
  selected,
  dropInside,
  onToggleExpand,
  onSelectGroup,
  onSelectGroupLines,
  onAddPresetToGroup,
  onRenameGroup,
  onToggleVisible,
  onDuplicateGroup,
  onUngroup,
  onDeleteGroup,
  onDragOver,
  onDrop,
  children,
}: GroupFolderItemProps) {
  const [renaming, setRenaming] = useState(false);
  const allHidden = tracks.length > 0 && tracks.every((t) => t.visible === false);
  const rowCls = [
    styles.row,
    selected ? styles.rowActive : "",
    allHidden ? styles.rowHidden : "",
    dropInside ? styles.dropInside : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <li
      className={styles.trackGroup}
      onDragOver={(e) => {
        e.preventDefault();
        onDragOver();
      }}
      onDrop={(e) => {
        e.preventDefault();
        onDrop();
      }}
    >
      <div className={rowCls} data-group-id={group.id}>
        <button
          type="button"
          className={styles.groupChevron}
          aria-expanded={expanded}
          aria-label={expanded ? `Collapse ${group.name}` : `Expand ${group.name}`}
          onClick={onToggleExpand}
        >
          <DisclosureChevron open={expanded} />
        </button>

        <button
          type="button"
          className={styles.rowMain}
          onClick={onSelectGroup}
          onDoubleClick={(e) => {
            e.stopPropagation();
            setRenaming(true);
          }}
        >
          <IconFolder size={ICON_SIZE.sm} />
          <InlineRename
            value={group.name}
            placeholder="Group"
            trigger="none"
            editing={renaming}
            onEditingChange={setRenaming}
            onCommit={onRenameGroup}
            ariaLabel="Group name"
          />
          {!renaming ? <span className={styles.groupCount}>{tracks.length}</span> : null}
        </button>

        <div className={styles.rowActions}>
          <Popover
            trigger={
              <span className={styles.miniBtn} title="Add element to group">
                <IconPlus size={ICON_SIZE.xs} />
              </span>
            }
          >
            {(close) => (
              <>
                {ADD_PRESET_ITEMS.map(([preset, label, icon]) => (
                  <button
                    key={preset}
                    type="button"
                    className={popoverStyles.item}
                    onClick={() => {
                      onAddPresetToGroup(preset);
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
            title={allHidden ? "Show group" : "Hide group"}
            onClick={onToggleVisible}
          >
            {allHidden ? <IconEyeOff size={ICON_SIZE.xs} /> : <IconEye size={ICON_SIZE.xs} />}
          </button>
          <Popover
            trigger={
              <span className={styles.miniBtn} title="More actions">
                <IconMore size={ICON_SIZE.xs} />
              </span>
            }
          >
            {(close) => (
              <>
                <button
                  type="button"
                  className={popoverStyles.item}
                  onClick={() => {
                    onSelectGroupLines();
                    close();
                  }}
                >
                  <span>Select lines</span>
                  <IconLayers size={ICON_SIZE.sm} />
                </button>
                <button
                  type="button"
                  className={popoverStyles.item}
                  onClick={() => {
                    close();
                    setRenaming(true);
                  }}
                >
                  <span>Rename</span>
                  <IconEdit size={ICON_SIZE.sm} />
                </button>
                <button
                  type="button"
                  className={popoverStyles.item}
                  onClick={() => {
                    onDuplicateGroup();
                    close();
                  }}
                >
                  <span>Duplicate</span>
                  <IconDuplicate size={ICON_SIZE.sm} />
                </button>
                <button
                  type="button"
                  className={popoverStyles.item}
                  onClick={() => {
                    onUngroup();
                    close();
                  }}
                >
                  <span>Ungroup</span>
                  <IconUngroup size={ICON_SIZE.sm} />
                </button>
                <div className={popoverStyles.divider} />
                <button
                  type="button"
                  className={`${popoverStyles.item} ${popoverStyles.itemDanger}`}
                  onClick={() => {
                    onDeleteGroup();
                    close();
                  }}
                >
                  <span>Delete</span>
                  <IconTrash size={ICON_SIZE.sm} />
                </button>
              </>
            )}
          </Popover>
        </div>
      </div>

      {expanded ? <ul className={styles.groupList}>{children}</ul> : null}
    </li>
  );
}
