import { useState } from "react";
import {
  decorationName,
  isEmptyShape,
  isWeather,
  type Kind,
  kinds,
  type Placement,
  type Source,
  screen,
  sourceKey,
  sourceName,
} from "../../../shared/scene/scene.js";
import { useNavigationField } from "../../state/navigation.js";
import { Button } from "../../ui/button.js";
import { IconButton } from "../../ui/icon-button.js";
import {
  IconChevronLeft,
  IconCircle,
  IconClose,
  IconDuplicate,
  IconEdit,
  IconFrame,
  IconMore,
  IconPlus,
  IconPointShape,
  IconSmoothCurve,
  IconTrash,
} from "../../ui/icons.js";
import { Actions, Modal } from "../../ui/modal.js";
import { popoverStyles as menu, Popover } from "../../ui/popover.js";
import { Action } from "../action.js";
import { detectPreset } from "../inspector/contour-tools.js";
import { icons } from "../inspector/panels.js";
import { useScenes } from "../scene-context.js";
import type { Session } from "../session.js";
import type { NewShape } from "../studio-commands.js";
import type { Studio } from "../use-studio.js";
import { DecorationRow, type OrderActions, OrderMenu } from "./decoration-row.js";
import { layerEntries, reorderEntries, reorderWithinShape } from "./layer-order.js";
import { LevelMenu } from "./level-menu.js";
import s from "./source-tree.module.css";
import { type DragHandlers, useListReorder } from "./use-list-reorder.js";

interface WidgetTreeProps {
  studio: Studio;
  session: Session;
  inspect: () => void;
  target?: Source;
  items?: Placement[];
}

const SHAPE_OPTIONS: { shape: NewShape; label: string; icon: typeof IconFrame }[] = [
  { shape: "point", label: "Point", icon: IconPointShape },
  { shape: "rectangle", label: "Frame", icon: IconFrame },
  { shape: "line", label: "Line", icon: IconSmoothCurve },
  { shape: "circle", label: "Circle", icon: IconCircle },
  { shape: "custom", label: "Custom", icon: IconEdit },
];

const ALL_KINDS = Object.keys(kinds) as Kind[];

function DecorationPicker({
  studio,
  inspect,
  target = screen,
  onDone,
}: Pick<WidgetTreeProps, "studio" | "inspect" | "target"> & { onDone?: () => void }) {
  const [chosenKind, setChosenKind] = useState<Kind | null>(null);
  useNavigationField("shapeFor", chosenKind ?? undefined, (saved) => {
    const kind = ALL_KINDS.find((entry) => entry === saved);
    if (kind && !isWeather(kind)) setChosenKind(kind);
  });

  if (chosenKind) {
    return (
      <div className={s.picker}>
        <button type="button" className={s.pickerBack} onClick={() => setChosenKind(null)}>
          <IconChevronLeft size={14} />
          <span>{kinds[chosenKind]} · Shape</span>
        </button>
        <div className={s.starter}>
          {SHAPE_OPTIONS.map(({ shape, label, icon: Icon }) => (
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
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={s.starter}>
      {ALL_KINDS.map((k) => {
        const Icon = icons[k];
        return (
          <button
            key={k}
            type="button"
            className={s.starterCard}
            onClick={() => {
              if (isWeather(k)) {
                onDone?.();
                inspect();
                studio.add(k, target);
                return;
              }

              setChosenKind(k);
            }}
          >
            <Icon size={18} />
            <span>{kinds[k]}</span>
          </button>
        );
      })}
    </div>
  );
}

const CONTOUR_KINDS = ALL_KINDS.filter((k) => !isWeather(k));

const SHAPE_META = {
  point: { label: "Point", icon: IconPointShape },
  rectangle: { label: "Frame", icon: IconFrame },
  circle: { label: "Circle", icon: IconCircle },
  line: { label: "Line", icon: IconSmoothCurve },
  custom: { label: "Custom", icon: IconEdit },
} as const;

function shapeMeta(item: Placement | undefined) {
  if (item?.pointShape) return SHAPE_META.point;
  return SHAPE_META[(item ? detectPreset(item) : undefined) ?? "custom"];
}

function ShapeGroup({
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
}: WidgetTreeProps & {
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
  const layered = !studio.layout && sources.length > 1;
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

        <Popover
          triggerQuiet
          triggerIcon
          trigger={<IconPlus size={14} />}
          screenKey={`attach:${lead.id}`}
          triggerLabel={`Add decoration to ${label}`}
          triggerTitle="Add decoration to shape"
          focusOptions
        >
          {(close) => (
            <div className={s.menu}>
              {CONTOUR_KINDS.map((k) => {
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
        </Popover>

        <Popover
          triggerQuiet
          triggerIcon
          trigger={<IconMore size={15} />}
          screenKey={`shape:${lead.id}`}
          triggerLabel={`Options for ${label}`}
          triggerTitle="Shape options"
          focusOptions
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
        </Popover>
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

function DecorationEntries({
  list,
  studio,
  session,
  inspect,
}: Pick<WidgetTreeProps, "studio" | "session" | "inspect"> & { list: Placement[] }) {
  const { makeDrag, makeEndDrop } = useListReorder();
  const entries = layerEntries(list, studio.styles);
  const topIds = entries.map((entry) => entry.id);

  function commitOrder(next: Placement[] | null) {
    if (!next) return;
    const scopedIds = new Set(list.map((item) => item.id));
    const kindCounts = new Map<string, number>();
    for (const item of list) {
      const k = studio.styles[item.style]?.kind ?? "lights";
      kindCounts.set(k, (kindCounts.get(k) ?? 0) + 1);
    }

    const stabilized = next.map((item) => {
      if (!scopedIds.has(item.id) || item.name?.trim()) return item;
      const k = studio.styles[item.style]?.kind ?? "lights";
      if ((kindCounts.get(k) ?? 0) <= 1) return item;
      return { ...item, name: decorationName(item, studio.project) };
    });

    studio.update({
      scene: studio.scene,
      id: studio.id,
      layout: studio.layout,
      project: { ...studio.project, items: stabilized },
    });
  }

  const endDrop = makeEndDrop("top", topIds, (fromId, toIndex) =>
    commitOrder(reorderEntries(studio.project.items, entries, fromId, toIndex)),
  );

  return (
    <ul className={s.treeList} {...endDrop}>
      {entries.map((entry, entryIndex) => {
        const topOrder: OrderActions = {
          canMoveUp: entryIndex > 0,
          canMoveDown: entryIndex < entries.length - 1,
          onMoveUp: () =>
            commitOrder(reorderEntries(studio.project.items, entries, entry.id, entryIndex - 1)),
          onMoveDown: () =>
            commitOrder(reorderEntries(studio.project.items, entries, entry.id, entryIndex + 1)),
        };
        const topDrag = makeDrag(
          "top",
          entry.id,
          entryIndex,
          (fromId, toIndex) =>
            commitOrder(reorderEntries(studio.project.items, entries, fromId, toIndex)),
          topIds,
        );

        if (entry.kind === "weather")
          return (
            <DecorationRow
              key={entry.id}
              item={entry.items[0]}
              studio={studio}
              session={session}
              inspect={inspect}
              order={topOrder}
              drag={topDrag}
            />
          );

        const meta = shapeMeta(entry.items[0]);
        const label = meta.label;
        const childIds = entry.items.map((child) => child.id);

        return (
          <ShapeGroup
            key={entry.contour}
            items={entry.items}
            label={label}
            icon={meta.icon}
            studio={studio}
            session={session}
            inspect={inspect}
            order={topOrder}
            drag={topDrag}
            childOrder={(childIdx) => ({
              canMoveUp: childIdx > 0,
              canMoveDown: childIdx < entry.items.length - 1,
              onMoveUp: () =>
                commitOrder(
                  reorderWithinShape(
                    studio.project.items,
                    entries,
                    entry.contour,
                    entry.items[childIdx]?.id ?? "",
                    childIdx - 1,
                  ),
                ),
              onMoveDown: () =>
                commitOrder(
                  reorderWithinShape(
                    studio.project.items,
                    entries,
                    entry.contour,
                    entry.items[childIdx]?.id ?? "",
                    childIdx + 1,
                  ),
                ),
            })}
            childDrag={(child, childIdx) =>
              makeDrag(
                entry.contour,
                child.id,
                childIdx,
                (fromId, toIndex) =>
                  commitOrder(
                    reorderWithinShape(
                      studio.project.items,
                      entries,
                      entry.contour,
                      fromId,
                      toIndex,
                    ),
                  ),
                childIds,
              )
            }
          />
        );
      })}
    </ul>
  );
}

export function WidgetTree({ studio, session, inspect, target = screen, items }: WidgetTreeProps) {
  const [adding, setAdding] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const list = items ?? studio.items;
  const empty = !list.length;
  useNavigationField("adding", adding ? sourceKey(target) : undefined, (saved) => {
    if (!empty && saved === sourceKey(target)) setAdding(true);
  });

  function confirmRemoveAll() {
    setConfirmClear(false);
    const key = sourceKey(target);
    const remaining = studio.project.items.filter(
      (entry) => entry.scene !== studio.scene || sourceKey(entry.target) !== key,
    );
    studio.update({
      scene: studio.scene,
      id: "",
      layout: studio.layout,
      project: { ...studio.project, items: remaining },
    });
  }

  return (
    <div className={s.tree} data-dock={session.dock}>
      <h2>
        Decorations
        {!empty && (
          <span className={s.treeActions}>
            <IconButton
              quiet
              active={adding}
              title={adding ? "Cancel adding" : "Add decoration"}
              onClick={() => setAdding((v) => !v)}
            >
              {adding ? <IconClose size={14} /> : <IconPlus size={14} />}
            </IconButton>
            {!adding && (
              <Popover
                triggerQuiet
                triggerIcon
                trigger={<IconMore size={15} />}
                triggerLabel="Decoration list options"
                triggerTitle="More options"
                focusOptions
              >
                {(close) => (
                  <div className={s.menu}>
                    <Action
                      danger
                      icon={<IconTrash size={15} />}
                      onClick={() => {
                        close();
                        if (studio.layout) studio.open("reset");
                        else setConfirmClear(true);
                      }}
                    >
                      Clear all
                    </Action>
                  </div>
                )}
              </Popover>
            )}
          </span>
        )}
      </h2>

      {empty || adding ? (
        <DecorationPicker
          studio={studio}
          inspect={inspect}
          target={target}
          onDone={empty ? undefined : () => setAdding(false)}
        />
      ) : (
        <DecorationEntries list={list} studio={studio} session={session} inspect={inspect} />
      )}

      {confirmClear && (
        <Modal title="Clear decorations" close={() => setConfirmClear(false)}>
          <p>
            Remove all decorations from <strong>{sourceName(target, studio.scene)}</strong>?
          </p>
          <Actions cancel={() => setConfirmClear(false)}>
            <Button data-confirm-danger onClick={confirmRemoveAll}>
              <IconTrash size={15} /> Clear all
            </Button>
          </Actions>
        </Modal>
      )}
    </div>
  );
}
