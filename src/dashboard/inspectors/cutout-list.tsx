import { type ReactNode, useState } from "react";
import { cutoutName } from "../../shared/geometry/cutouts.js";
import { shapeExtent } from "../../shared/geometry/transform-path.js";
import { W } from "../../shared/scene/scene.js";
import { type Cutout, MAX_CUTOUTS } from "../../shared/widget/cutouts.js";
import { Action } from "../studio/action.js";
import { InlineNameInput } from "../studio/decoration-name.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { Button } from "../ui/button.js";
import { IconButton } from "../ui/icon-button.js";
import {
  IconCheck,
  IconCopy,
  IconDuplicate,
  IconEdit,
  IconEye,
  IconEyeOff,
  IconTrash,
} from "../ui/icons.js";
import { MenuButton, Popover, PopoverChevron } from "../ui/popover.js";
import { AddCutout, type CutoutChoice, type CutoutShape, cutoutIcon } from "./cutout-add.js";
import styles from "./cutout-list.module.css";

export interface CutoutListProps {
  editingId?: string;
  draft?: boolean;
  copy: (cut: Cutout) => void;
  clipboard?: Cutout;
  shapes: () => CutoutChoice[];
  sources: () => CutoutChoice[];
  importShape: (shape: CutoutShape, name: string) => void;
  items: Cutout[];
  edit: (id: string) => void;
  add: (shape: "rectangle" | "circle" | "custom") => void;
  change: (items: Cutout[]) => void;
  defaultOpen?: boolean;
  forceOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
}

function duplicate(item: Cutout, items: Cutout[]): Cutout {
  const extents = shapeExtent(item.points, item.curves, true).map(([x]) => x);
  const dx = Math.max(...extents) + 20 <= W ? 20 : Math.min(...extents) >= 20 ? -20 : 0;
  return {
    ...item,
    id: crypto.randomUUID(),
    name: cutoutName(items, item.name),
    rotationBase: undefined,
    points: item.points.map(([x, y]) => [x + dx, y]),
  };
}

function CutoutName({
  item,
  commit,
  onDone,
}: {
  item: Cutout;
  commit: (name: string) => void;
  onDone: () => void;
}) {
  return (
    <InlineNameInput
      initial={item.name}
      label="Cutout name"
      className={styles.input}
      onCommit={(trimmed) => {
        const name = trimmed || item.name;
        if (name !== item.name) commit(name);
      }}
      onDone={onDone}
    />
  );
}

interface RowProps {
  item: Cutout;
  full: boolean;
  duplicate: () => void;
  copy: () => void;
  remove: () => void;
}

function RowMenu({ row, rename }: { row: RowProps; rename: () => void }) {
  const { item, full, copy, duplicate, remove } = row;
  return (
    <MenuButton
      label={`Options for ${item.name}`}
      title="Cutout options"
      screenKey={`cutout:${item.id}:options`}
    >
      {(close) => {
        const run = (action: () => void) => () => {
          close();
          action();
        };

        return (
          <>
            <Action icon={<IconEdit size={15} />} onClick={run(rename)}>
              Rename
            </Action>
            <Action icon={<IconDuplicate size={15} />} disabled={full} onClick={run(duplicate)}>
              Duplicate
            </Action>
            <Action icon={<IconCopy size={15} />} onClick={run(copy)}>
              Copy
            </Action>
            <Action icon={<IconTrash size={15} />} danger onClick={run(remove)}>
              Delete
            </Action>
          </>
        );
      }}
    </MenuButton>
  );
}

function CutoutSelectPopover({
  items,
  current,
  edit,
}: {
  items: Cutout[];
  current?: Cutout;
  edit: (id: string) => void;
}) {
  const CurrentIcon = current ? cutoutIcon(current) : undefined;
  const label = current ? `Selected cutout: ${current.name}` : "Select cutout";
  return (
    <Popover
      align="left"
      matchWidth
      focusOptions
      title={current ? "Selected cutout" : "Select cutout"}
      className={styles.selectWrap}
      trigger={(trigger) => (
        <Button {...trigger} className={styles.selectTrigger} aria-label={label} title={label}>
          <span className={styles.triggerLabel}>
            {CurrentIcon && <CurrentIcon size={14} />}
            <span>{current ? current.name : "Select cutout…"}</span>
          </span>
          <PopoverChevron />
        </Button>
      )}
    >
      {(close) => (
        <ul className={styles.list}>
          {items.map((item) => {
            const Icon = cutoutIcon(item);
            const active = Boolean(current && item.id === current.id);
            return (
              <li
                key={item.id}
                className={styles.row}
                data-active={active}
                data-hidden={item.hidden}
              >
                <button
                  type="button"
                  className={styles.name}
                  aria-pressed={active}
                  onClick={() => {
                    edit(item.id);
                    close();
                  }}
                >
                  <Icon size={14} />
                  <span>{item.name}</span>
                  {active && <IconCheck size={14} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Popover>
  );
}

function CutoutBar({
  list,
  current,
  full,
  renaming,
  setRenamingId,
  updateCurrent,
}: {
  list: CutoutListProps;
  current?: Cutout;
  full: boolean;
  renaming: boolean;
  setRenamingId: (id: string | null) => void;
  updateCurrent: (patch: Partial<Cutout>) => void;
}) {
  const { items, edit, change } = list;
  const CurrentIcon = current ? cutoutIcon(current) : undefined;

  return (
    <div className={styles.bar}>
      {renaming && current && CurrentIcon ? (
        <div className={styles.renameBox}>
          <CurrentIcon size={14} />
          <CutoutName
            key={current.id}
            item={current}
            commit={(name) => updateCurrent({ name })}
            onDone={() => setRenamingId(null)}
          />
        </div>
      ) : (
        <CutoutSelectPopover items={items} current={current} edit={edit} />
      )}
      {current && (
        <>
          <IconButton
            quiet
            title={`${current.hidden ? "Show" : "Hide"} ${current.name}`}
            onClick={() => updateCurrent({ hidden: !current.hidden })}
          >
            {current.hidden ? <IconEyeOff size={14} /> : <IconEye size={14} />}
          </IconButton>
          <RowMenu
            row={{
              item: current,
              full,
              copy: () => list.copy(current),
              duplicate: () => {
                const copy = duplicate(current, items);
                change([...items, copy]);
                edit(copy.id);
              },
              remove: () => {
                const remaining = items.filter((entry) => entry.id !== current.id);
                change(remaining);
                const next = remaining[0];
                if (next) edit(next.id);
              },
            }}
            rename={() => setRenamingId(current.id)}
          />
        </>
      )}
    </div>
  );
}

export function CutoutList(list: CutoutListProps) {
  const { items, change, editingId, draft, defaultOpen = true, forceOpen, onOpenChange } = list;
  const full = items.length >= MAX_CUTOUTS;
  const [renamingId, setRenamingId] = useState<string | null>(null);
  if (renamingId && (draft || renamingId !== editingId)) setRenamingId(null);

  const current = editingId ? items.find((item) => item.id === editingId) : undefined;
  const renaming = Boolean(!draft && current && renamingId === current.id);

  const updateCurrent = (patch: Partial<Cutout>) => {
    if (!current) return;
    change(items.map((entry) => (entry.id === current.id ? { ...current, ...patch } : entry)));
  };

  return (
    <AccordionCard
      title="Cutouts"
      preferenceKey="cutouts"
      defaultOpen={defaultOpen}
      forceOpen={forceOpen}
      onOpenChange={onOpenChange}
      summary={items.length ? `${items.length}` : "None"}
      actions={<AddCutout full={full} list={list} />}
    >
      {!draft &&
        (!items.length ? (
          <span className={styles.empty}>No cutouts yet.</span>
        ) : (
          <CutoutBar
            list={list}
            current={current}
            full={full}
            renaming={renaming}
            setRenamingId={setRenamingId}
            updateCurrent={updateCurrent}
          />
        ))}
      {list.children}
    </AccordionCard>
  );
}
