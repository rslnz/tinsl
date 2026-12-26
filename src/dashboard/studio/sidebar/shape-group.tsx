import { useState } from "react";
import {
  closedPath,
  isEmptyShape,
  type Kind,
  kinds,
  needsArea,
  type Placement,
  type Source,
  screen,
} from "../../../shared/scene/scene.js";
import { useNavigationField } from "../../state/navigation.js";
import {
  IconChevronLeft,
  IconCircle,
  IconDuplicate,
  IconEdit,
  IconFrame,
  IconPlus,
  IconPointShape,
  IconSmoothCurve,
  IconTrash,
} from "../../ui/icons.js";
import { MenuButton, popoverStyles as menu } from "../../ui/popover.js";
import { Action } from "../action.js";
import { detectPreset } from "../inspector/contour-tools.js";
import { icons } from "../inspector/panels.js";
import { useScenes } from "../scene-context.js";
import type { NewShape } from "../studio-commands.js";
import type { Studio } from "../use-studio.js";
import type { DecorationSession } from "./decoration-actions.js";
import { DecorationRow, type OrderActions, OrderMenu } from "./decoration-row.js";
import { LevelMenu } from "./level-menu.js";
import s from "./source-tree.module.css";
import type { DragHandlers } from "./use-list-reorder.js";

const ALL_KINDS = Object.keys(kinds) as Kind[];

const SHAPE_ORDER: readonly NewShape[] = ["point", "rectangle", "line", "circle", "custom"];

const SHAPE_META = {
  point: { label: "Point", icon: IconPointShape },
  rectangle: { label: "Frame", icon: IconFrame },
  circle: { label: "Circle", icon: IconCircle },
  line: { label: "Line", icon: IconSmoothCurve },
  custom: { label: "Custom", icon: IconEdit },
} as const;

export function shapeMeta(item: Placement | undefined) {
  if (item?.pointShape) return SHAPE_META.point;
  return SHAPE_META[(item ? detectPreset(item) : undefined) ?? "custom"];
}

export function DecorationPicker({
  studio,
  inspect,
  target = screen,
  onDone,
}: {
  studio: Pick<Studio, "addShape">;
  inspect: () => void;
  target?: Source;
  onDone?: () => void;
}) {
  const [chosenKind, setChosenKind] = useState<Kind | null>(null);
  useNavigationField("shapeFor", chosenKind ?? undefined, (saved) => {
    const kind = ALL_KINDS.find((entry) => entry === saved);
    if (kind) setChosenKind(kind);
  });

  if (chosenKind) {
    return (
      <div className={s.picker}>
        <button type="button" className={s.pickerBack} onClick={() => setChosenKind(null)}>
          <IconChevronLeft size={14} />
          <span>{kinds[chosenKind]} · Shape</span>
        </button>
        <div className={s.starter}>
          {SHAPE_ORDER.filter(
            (shape) => !needsArea(chosenKind) || (shape !== "point" && shape !== "line"),
          ).map((shape) => {
            const { label, icon: Icon } = SHAPE_META[shape];
            return (
              <button
                key={shape}
                type="button"
                className={s.starterCard}
                onClick={() => {
                  setChosenKind(null);
                  onDone?.();
                  inspect();
                  studio.addShape(shape, chosenKind, target);
                }}
              >
                <Icon size={18} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className={s.starter}>
      {ALL_KINDS.map((k) => {
        const Icon = icons[k];
        return (
          <button key={k} type="button" className={s.starterCard} onClick={() => setChosenKind(k)}>
            <Icon size={18} />
            <span>{kinds[k]}</span>
          </button>
        );
      })}
    </div>
  );
}

function ShapeHeaderMenus({
  items,
  label,
  sources,
  studio,
  inspect,
  order,
}: {
  items: Placement[];
  label: string;
  sources: Source[];
  studio: Pick<Studio, "layout" | "attach" | "patchGroup" | "duplicateGroup" | "removeGroup">;
  inspect: () => void;
  order: OrderActions;
}) {
  const lead = items[0];
  if (!lead) return null;
  const layered = !studio.layout && sources.length > 1;
  return (
    <>
      <MenuButton
        icon={<IconPlus size={14} />}
        screenKey={`attach:${lead.id}`}
        label={`Add decoration to ${label}`}
        title="Add decoration to shape"
      >
        {(close) => (
          <div className={s.menu}>
            {ALL_KINDS.filter((k) => !needsArea(k) || closedPath(lead)).map((k) => {
              const Icon = icons[k];
              return (
                <Action
                  key={k}
                  icon={<Icon size={15} />}
                  onClick={() => {
                    close();
                    inspect();
                    studio.attach(lead, k);
                  }}
                >
                  {kinds[k]}
                </Action>
              );
            })}
          </div>
        )}
      </MenuButton>

      <MenuButton
        screenKey={`shape:${lead.id}`}
        label={`Options for ${label}`}
        title="Shape options"
      >
        {(close) => (
          <div className={s.menu}>
            {layered && (
              <>
                <LevelMenu
                  sources={sources}
                  item={lead}
                  patch={(_, delta) => studio.patchGroup(items, delta)}
                  close={close}
                />
                <div className={menu.divider} />
              </>
            )}
            <OrderMenu order={order} close={close} />
            <Action
              icon={<IconDuplicate size={15} />}
              onClick={() => {
                close();
                studio.duplicateGroup(items);
              }}
            >
              Duplicate
            </Action>
            <div className={menu.divider} />
            <Action
              danger
              icon={<IconTrash size={15} />}
              onClick={() => {
                close();
                studio.removeGroup(items);
              }}
            >
              Delete
            </Action>
          </div>
        )}
      </MenuButton>
    </>
  );
}

export function ShapeGroup({
  items,
  label,
  icon: ShapeIcon,
  studio,
  session,
  inspect,
  order,
  drag,
  childOrder,
  childDrag,
}: {
  studio: Studio;
  session: DecorationSession;
  inspect: () => void;
  items: Placement[];
  label: string;
  icon: typeof IconFrame;
  order: OrderActions;
  drag: DragHandlers;
  childOrder: (index: number) => OrderActions;
  childDrag: (item: Placement, index: number) => DragHandlers;
}) {
  const lead = items[0];
  const sources = useScenes().scenes[lead?.scene ?? 0]?.sources ?? [];
  if (!lead) return null;

  const decorations = items.filter((entry) => !isEmptyShape(entry));
  const active = decorations.some((entry) => entry.id === studio.item?.id);

  return (
    <li
      className={s.shapeGroup}
      data-active={active}
      data-dragging={drag.dragging || undefined}
      data-drop={drag.dropEdge}
      draggable
      onDragStart={drag.onDragStart}
      onDragOver={drag.onDragOver}
      onDrop={drag.onDrop}
      onDragEnd={drag.onDragEnd}
    >
      <div className={s.shapeHead}>
        <span className={s.shapeName}>
          <ShapeIcon size={14} />
          <span>{label}</span>
        </span>
        <ShapeHeaderMenus
          items={items}
          label={label}
          sources={sources}
          studio={studio}
          inspect={inspect}
          order={order}
        />
      </div>

      {decorations.length > 0 ? (
        <ul className={s.shapeChildren}>
          {decorations.map((item, idx) => (
            <DecorationRow
              key={item.id}
              item={item}
              studio={studio}
              session={session}
              inspect={inspect}
              order={childOrder(idx)}
              drag={childDrag(item, idx)}
            />
          ))}
        </ul>
      ) : (
        <div className={s.shapeEmpty}>No decorations</div>
      )}
    </li>
  );
}
