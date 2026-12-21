import { useLayoutEffect, useRef, useState } from "react";
import { ellipseAxes } from "../../shared/geometry/circle.js";
import { shapeExtent } from "../../shared/geometry/transform-path.js";
import { W } from "../../shared/scene/scene.js";
import { MAX_TEXTURE_CUTOUTS, type TextureCutout } from "../../shared/widget/textures.js";
import { Action } from "../studio/action.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { IconButton } from "../ui/icon-button.js";
import {
  IconCircle,
  IconDuplicate,
  IconEdit,
  IconEye,
  IconEyeOff,
  IconFrame,
  IconMore,
  IconPlus,
  IconScissors,
  IconTrash,
} from "../ui/icons.js";
import { Popover } from "../ui/popover.js";
import styles from "./cutout-list.module.css";

export interface CutoutListProps {
  items: TextureCutout[];
  edit: (id: string) => void;
  show: (id: string | null) => void;
  add: (shape: "rectangle" | "circle" | "custom") => void;
  change: (items: TextureCutout[]) => void;
}

const shapes = [
  { shape: "rectangle", label: "Rectangle", Icon: IconFrame },
  { shape: "circle", label: "Circle", Icon: IconCircle },
  { shape: "custom", label: "Custom", Icon: IconScissors },
] as const;

function iconFor({ points, curves }: TextureCutout): typeof IconFrame {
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

function duplicate(item: TextureCutout, items: TextureCutout[]): TextureCutout {
  const extents = shapeExtent(item.points, item.curves, true).map(([x]) => x);
  const dx = Math.max(...extents) + 20 <= W ? 20 : Math.min(...extents) >= 20 ? -20 : 0;
  const base = item.name.slice(0, 40).trimEnd();
  let name = `${base} copy`;
  for (let i = 2; items.some((other) => other.name === name); i++) name = `${base} copy ${i}`;

  return {
    ...item,
    id: crypto.randomUUID(),
    name,
    rotationBase: undefined,
    points: item.points.map(([x, y]) => [x + dx, y]),
  };
}

function CutoutName({ item, commit }: { item: TextureCutout; commit: (name: string) => void }) {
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
  item: TextureCutout;
  full: boolean;
  edit: CutoutListProps["edit"];
  show: CutoutListProps["show"];
  update: (patch: Partial<TextureCutout>) => void;
  copy: () => void;
  remove: () => void;
}

function CutoutRow({ item, full, edit, show, update, copy, remove }: RowProps) {
  const [renaming, setRenaming] = useState(false);
  const Icon = iconFor(item);

  return (
    <li
      className={styles.row}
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
      <Popover
        triggerQuiet
        triggerIcon
        trigger={<IconMore size={15} />}
        triggerLabel={`Options for ${item.name}`}
        triggerTitle="Cutout options"
        screenKey={`cutout:${item.id}:options`}
        focusOptions
      >
        {(close) => (
          <>
            <Action
              icon={<IconEdit size={15} />}
              onClick={() => {
                close();
                setRenaming(true);
              }}
            >
              Rename
            </Action>
            <Action
              icon={<IconDuplicate size={15} />}
              disabled={full}
              onClick={() => {
                close();
                copy();
              }}
            >
              Duplicate
            </Action>
            <Action
              icon={<IconTrash size={15} />}
              danger
              onClick={() => {
                close();
                remove();
              }}
            >
              Delete
            </Action>
          </>
        )}
      </Popover>
    </li>
  );
}

function AddCutout({ add, full }: { add: CutoutListProps["add"]; full: boolean }) {
  return (
    <Popover
      trigger={<IconPlus size={15} />}
      triggerIcon
      triggerQuiet
      triggerLabel="Add cutout"
      triggerTitle="Add cutout"
      screenKey="cutouts:add"
      disabled={full}
      focusOptions
    >
      {(close) =>
        shapes.map(({ shape, label, Icon }) => (
          <Action
            key={shape}
            icon={<Icon size={15} />}
            onClick={() => {
              close();
              add(shape);
            }}
          >
            {label}
          </Action>
        ))
      }
    </Popover>
  );
}

export function CutoutList({ items, edit, show, add, change }: CutoutListProps) {
  const full = items.length >= MAX_TEXTURE_CUTOUTS;

  return (
    <AccordionCard
      title="Cutouts"
      preferenceKey="texture-cutouts"
      defaultOpen={items.length > 0}
      summary={items.length ? String(items.length) : undefined}
      actions={<AddCutout full={full} add={add} />}
      onOpenChange={(open) => {
        if (!open) show(null);
      }}
    >
      {items.length > 0 ? (
        <ul className={styles.list}>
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
              copy={() => change([...items, duplicate(item, items)])}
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
