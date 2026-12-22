import { useLayoutEffect, useRef, useState } from "react";
import { ellipseAxes } from "../../shared/geometry/circle.js";
import { cutoutName } from "../../shared/geometry/cutouts.js";
import { shapeExtent } from "../../shared/geometry/transform-path.js";
import { W } from "../../shared/scene/scene.js";
import { type Cutout, MAX_CUTOUTS } from "../../shared/widget/cutouts.js";
import { Action } from "../studio/action.js";
import { Submenu } from "../studio/submenu.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { IconButton } from "../ui/icon-button.js";
import {
  IconBroadcast,
  IconCircle,
  IconCopy,
  IconDuplicate,
  IconEdit,
  IconEye,
  IconEyeOff,
  IconFrame,
  IconMore,
  IconPaste,
  IconPlus,
  IconScissors,
  IconTransform,
  IconTrash,
} from "../ui/icons.js";
import { Popover } from "../ui/popover.js";
import styles from "./cutout-list.module.css";

type CutoutShape = Omit<Cutout, "id" | "name" | "softness"> & { softness?: number };
interface Choice {
  key: string;
  label: string;
  shape: CutoutShape;
}

export interface CutoutListProps {
  owner: string;
  setOwner: (id?: string) => void;
  hovered?: string;
  copy: (cut: Cutout) => void;
  clipboard?: Cutout;
  shapes: () => Choice[];
  sources: () => Choice[];
  importShape: (shape: CutoutShape, name: string) => void;
  items: Cutout[];
  edit: (id: string) => void;
  show: (id: string | null) => void;
  add: (shape: "rectangle" | "circle" | "custom") => void;
  change: (items: Cutout[]) => void;
}

const shapes = [
  { shape: "rectangle", label: "Rectangle", Icon: IconFrame },
  { shape: "circle", label: "Circle", Icon: IconCircle },
  { shape: "custom", label: "Custom", Icon: IconScissors },
] as const;

function iconFor({ points, curves }: CutoutShape): typeof IconFrame {
  if (curves && ellipseAxes(points, curves)) return IconCircle;

  if (points.length === 4 && !Object.keys(curves ?? {}).length) {
    const [a, b, c, d] = points;
    if (!a || !b || !c || !d) return IconScissors;
    const midpointsMatch =
      Math.abs(a[0] + c[0] - b[0] - d[0]) < 1e-7 && Math.abs(a[1] + c[1] - b[1] - d[1]) < 1e-7;
    if (midpointsMatch) return IconFrame;
  }

  return IconScissors;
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

function CutoutName({ item, commit }: { item: Cutout; commit: (name: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  return (
    <input
      ref={input}
      className={styles.input}
      aria-label="Cutout name"
      defaultValue={item.name}
      maxLength={48}
      onBlur={(event) => commit(event.currentTarget.value.trim() || item.name)}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || (event.key !== "Escape" && event.key !== "Enter"))
          return;
        event.preventDefault();
        if (event.key === "Escape") event.currentTarget.value = item.name;
        event.currentTarget.blur();
      }}
    />
  );
}

interface RowProps {
  item: Cutout;
  full: boolean;
  edit: CutoutListProps["edit"];
  show: CutoutListProps["show"];
  update: (patch: Partial<Cutout>) => void;
  duplicate: () => void;
  copy: () => void;
  active: boolean;
  remove: () => void;
}

function CutoutRow(props: RowProps) {
  const { item, edit, show, update, active } = props;
  const [renaming, setRenaming] = useState(false);
  const Icon = iconFor(item);

  return (
    <li
      className={styles.row}
      data-active={active}
      data-hidden={item.hidden}
      onPointerEnter={(event) => {
        if (event.pointerType !== "touch" && !event.buttons) show(item.id);
      }}
      onPointerLeave={() => show(null)}
    >
      {renaming ? (
        <div className={styles.name}>
          <Icon size={14} />
          <CutoutName
            item={item}
            commit={(name) => {
              if (name !== item.name) update({ name });
              setRenaming(false);
            }}
          />
        </div>
      ) : (
        <button type="button" className={styles.name} onClick={() => edit(item.id)}>
          <Icon size={14} />
          <span>{item.name}</span>
        </button>
      )}
      <IconButton
        quiet
        title={`${item.hidden ? "Show" : "Hide"} ${item.name}`}
        onClick={() => update({ hidden: !item.hidden })}
      >
        {item.hidden ? <IconEyeOff size={14} /> : <IconEye size={14} />}
      </IconButton>
      <RowMenu row={props} rename={() => setRenaming(true)} />
    </li>
  );
}

function RowMenu({ row, rename }: { row: RowProps; rename: () => void }) {
  const { item, full, copy, duplicate, remove } = row;
  return (
    <Popover
      triggerQuiet
      triggerIcon
      trigger={<IconMore size={15} />}
      triggerLabel={`Options for ${item.name}`}
      triggerTitle="Cutout options"
      screenKey={`cutout:${item.id}:options`}
      focusOptions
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
    </Popover>
  );
}

function Choices({ choices, select }: { choices: Choice[]; select: (choice: Choice) => void }) {
  return choices.map((choice) => {
    const Shape = iconFor(choice.shape);
    return (
      <Action
        key={choice.key}
        title={choice.label}
        icon={<Shape size={15} />}
        onClick={() => select(choice)}
      >
        {choice.label}
      </Action>
    );
  });
}

function ImportMenu({
  list,
  close,
  active,
  setActive,
}: {
  list: CutoutListProps;
  close: () => void;
  active?: string;
  setActive: React.Dispatch<React.SetStateAction<string | undefined>>;
}) {
  const { clipboard } = list;
  const groups = [
    { label: "From shape", Icon: IconTransform, choices: list.shapes() },
    { label: "From OBS source", Icon: IconBroadcast, choices: list.sources() },
  ];
  function select({ label, shape }: Omit<Choice, "key">) {
    close();
    list.importShape(shape, label);
  }

  return (
    <>
      {groups.map(
        ({ label, Icon, choices }) =>
          choices.length > 0 && (
            <Submenu
              key={label}
              label={label}
              icon={<Icon size={15} />}
              active={active === label}
              setActive={(open) =>
                setActive((prev) => (open ? label : prev === label ? undefined : prev))
              }
            >
              <Choices choices={choices} select={select} />
            </Submenu>
          ),
      )}
      {clipboard && (
        <Action
          icon={<IconPaste size={15} />}
          onClick={() => select({ shape: clipboard, label: clipboard.name })}
        >
          Paste cutout
        </Action>
      )}
    </>
  );
}

function AddCutout({ list, full }: { list: CutoutListProps; full: boolean }) {
  const [active, setActive] = useState<string>();
  const reset = () => setActive(undefined);
  return (
    <Popover
      onBack={active ? reset : undefined}
      onDismiss={reset}
      trigger={<IconPlus size={15} />}
      triggerIcon
      triggerQuiet
      triggerLabel="Add cutout"
      triggerTitle="Add cutout"
      screenKey="cutouts:add"
      disabled={full}
      focusOptions
    >
      {(close) => (
        <>
          {shapes.map(({ shape, label, Icon }) => (
            <Action
              key={shape}
              icon={<Icon size={15} />}
              onClick={() => {
                close();
                list.add(shape);
              }}
            >
              {label}
            </Action>
          ))}
          <ImportMenu active={active} setActive={setActive} list={list} close={close} />
        </>
      )}
    </Popover>
  );
}

function GuideOwner({ owner, setOwner }: Pick<CutoutListProps, "owner" | "setOwner">) {
  useLayoutEffect(() => {
    setOwner(owner);
    return () => setOwner(undefined);
  }, [owner, setOwner]);
  return null;
}

export function CutoutList(list: CutoutListProps) {
  const { items, edit, show, change } = list;
  const full = items.length >= MAX_CUTOUTS;

  return (
    <AccordionCard
      title="Cutouts"
      preferenceKey="texture-cutouts"
      defaultOpen={items.length > 0}
      summary={items.length ? String(items.length) : undefined}
      actions={<AddCutout full={full} list={list} />}
      onOpenChange={(open) => {
        if (!open) show(null);
      }}
    >
      {items.length > 0 ? (
        <ul className={styles.list}>
          <GuideOwner owner={list.owner} setOwner={list.setOwner} />
          {items.map((item) => (
            <CutoutRow
              key={item.id}
              item={item}
              full={full}
              edit={edit}
              show={show}
              update={(patch) =>
                change(
                  items.map((current) =>
                    current.id === item.id ? { ...item, ...patch } : current,
                  ),
                )
              }
              active={list.hovered === item.id}
              copy={() => list.copy(item)}
              duplicate={() => change([...items, duplicate(item, items)])}
              remove={() => {
                show(null);
                change(items.filter((current) => current.id !== item.id));
              }}
            />
          ))}
        </ul>
      ) : (
        <span className={styles.empty}>No cutouts</span>
      )}
    </AccordionCard>
  );
}
