import { type DragEvent, useEffect, useRef, useState } from "react";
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
} from "../../shared/scene.js";
import { Button } from "../ui/button.js";
import { IconButton } from "../ui/icon-button.js";
import {
  IconArrowDown,
  IconArrowUp,
  IconChevronLeft,
  IconCircle,
  IconClose,
  IconDuplicate,
  IconEdit,
  IconEye,
  IconEyeOff,
  IconFrame,
  IconMore,
  IconPlus,
  IconSmoothCurve,
  IconTrash,
} from "../ui/icons.js";
import { Actions, Modal } from "../ui/modal.js";
import { popoverStyles as menu, Popover } from "../ui/popover.js";
import { Action } from "./action.js";
import { detectPreset } from "./contour-tools.js";
import { DecorationActions } from "./decoration-actions.js";
import { layerEntries, reorderEntries, reorderWithinShape } from "./layer-order.js";
import { LevelMenu } from "./level-menu.js";
import { icons } from "./panels.js";
import { useScenes } from "./scene-context.js";
import type { Session } from "./session.js";
import s from "./source-tree.module.css";
import type { Studio } from "./use-studio.js";

interface WidgetTreeProps {
  studio: Studio;
  session: Session;
  inspect: () => void;
  target?: Source;
  items?: Placement[];
}

type NewShape = "rectangle" | "line" | "circle" | "custom";

const SHAPE_OPTIONS: { shape: NewShape; label: string; icon: typeof IconFrame }[] = [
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

interface OrderActions {
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
}

interface DragHandlers {
  dragging: boolean;
  dropEdge?: "before" | "after";
  onDragStart: (e: DragEvent) => void;
  onDragOver: (e: DragEvent) => void;
  onDrop: (e: DragEvent) => void;
  onDragEnd: () => void;
}

function OrderMenu({ order, close }: { order: OrderActions; close: () => void }) {
  if (!order.canMoveUp && !order.canMoveDown) return null;

  return (
    <>
      <Action
        icon={<IconArrowUp size={15} />}
        disabled={!order.canMoveUp}
        onClick={() => {
          close();
          order.onMoveUp();
        }}
      >
        Move up
      </Action>
      <Action
        icon={<IconArrowDown size={15} />}
        disabled={!order.canMoveDown}
        onClick={() => {
          close();
          order.onMoveDown();
        }}
      >
        Move down
      </Action>
      <div className={menu.divider} />
    </>
  );
}

function DecorationOptions({
  item,
  name,
  studio,
  session,
  onRename,
  order,
}: {
  item: Placement;
  name: string;
  studio: Studio;
  session: Session;
  onRename: () => void;
  order?: OrderActions;
}) {
  const [submenu, showSubmenu] = useState<"shape" | null>(null);
  const style = studio.styles[item.style];
  const sources = useScenes().scenes[item.scene]?.sources ?? [];
  const layered = !studio.layout && !item.contour && sources.length > 1;
  if (!style) return null;

  return (
    <Popover
      triggerQuiet
      triggerIcon
      trigger={<IconMore size={15} />}
      triggerLabel={`Options for ${name}`}
      triggerTitle="Decoration options"
      focusOptions
    >
      {(close) => {
        const dismiss = () => {
          showSubmenu(null);
          close();
        };

        return (
          <div className={s.menu}>
            {layered && (
              <>
                <LevelMenu sources={sources} item={item} patch={studio.patch} close={dismiss} />
                <div className={menu.divider} />
              </>
            )}
            {order && <OrderMenu order={order} close={dismiss} />}
            <DecorationActions
              studio={studio}
              session={session}
              item={item}
              close={dismiss}
              onRename={onRename}
              shapeOpen={submenu === "shape"}
              showShape={(open) => showSubmenu(open ? "shape" : null)}
            />
            <div className={menu.divider} />
            <Action
              danger
              icon={<IconTrash size={15} />}
              onClick={() => {
                dismiss();
                studio.remove(item);
              }}
            >
              Delete
            </Action>
          </div>
        );
      }}
    </Popover>
  );
}

function selectInput(input: HTMLInputElement | null) {
  input?.focus();
  input?.select();
}

function DecorationRow({
  item,
  studio,
  session,
  inspect,
  order,
  drag,
}: WidgetTreeProps & {
  item: Placement;
  order?: OrderActions;
  drag?: DragHandlers;
}) {
  const [renaming, setRenaming] = useState(false);
  const style = studio.styles[item.style];
  const kind = style?.kind ?? "lights";
  const Icon = icons[kind];
  const name = decorationName(item, studio.project);
  const active = studio.item?.id === item.id;

  function commitName(raw: string) {
    const trimmed = raw.trim();
    const next = trimmed || undefined;
    if (next !== item.name) studio.patch(item, { name: next });
    setRenaming(false);
  }

  return (
    <li
      className={s.effect}
      data-active={active}
      data-hidden={item.hidden}
      data-dragging={drag?.dragging || undefined}
      data-drop={drag?.dropEdge}
      draggable={Boolean(drag) && !renaming}
      onDragStart={drag?.onDragStart}
      onDragOver={drag?.onDragOver}
      onDrop={drag?.onDrop}
      onDragEnd={drag?.onDragEnd}
    >
      {renaming ? (
        <div className={s.name}>
          <Icon size={14} />
          <input
            ref={selectInput}
            className={s.inlineName}
            aria-label="Decoration name"
            defaultValue={name}
            maxLength={48}
            onBlur={(e) => commitName(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Escape") {
                e.preventDefault();
                setRenaming(false);
              } else if (e.key === "Enter") {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
          />
        </div>
      ) : (
        <button
          type="button"
          aria-pressed={active}
          className={s.name}
          onDoubleClick={() => setRenaming(true)}
          onClick={() => {
            inspect();
            studio.focus(item.id);
          }}
        >
          <Icon size={14} />
          <span>{name}</span>
        </button>
      )}
      <IconButton
        quiet
        disabled={item.suspended !== undefined}
        title={
          item.suspended !== undefined
            ? "Source unavailable"
            : `${item.hidden ? "Show" : "Hide"} ${name}`
        }
        aria-label={`${item.hidden ? "Show" : "Hide"} ${name}`}
        onClick={() => {
          if (item.suspended === undefined) studio.patch(item, { hidden: !item.hidden });
        }}
      >
        {item.hidden ? <IconEyeOff size={14} /> : <IconEye size={14} />}
      </IconButton>
      <DecorationOptions
        item={item}
        name={name}
        studio={studio}
        session={session}
        onRename={() => setRenaming(true)}
        order={order}
      />
    </li>
  );
}

const CONTOUR_KINDS = ALL_KINDS.filter((k) => !isWeather(k));

const SHAPE_META = {
  rectangle: { label: "Frame", icon: IconFrame },
  circle: { label: "Circle", icon: IconCircle },
  line: { label: "Line", icon: IconSmoothCurve },
  custom: { label: "Custom", icon: IconEdit },
} as const;

function shapeMeta(item: Placement | undefined) {
  return SHAPE_META[(item ? detectPreset(item) : undefined) ?? "custom"];
}

function dropEdgeFor(
  from: number,
  index: number,
  clientY: number,
  rect: DOMRect,
): "before" | "after" {
  if (index === from + 1) return "after";
  if (index === from - 1) return "before";

  return clientY < rect.top + rect.height / 2 ? "before" : "after";
}

function targetDropIndex(from: number, over: number, edge: "before" | "after") {
  if (edge === "before") return from < over ? over - 1 : over;
  return from < over ? over : over + 1;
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

function useListReorder() {
  const [drag, setDrag] = useState<{ scope: string; id: string } | null>(null);
  const [drop, setDrop] = useState<{ scope: string; id: string; edge: "before" | "after" } | null>(
    null,
  );
  const pending = useRef<(() => void) | null>(null);

  function clearDrop() {
    pending.current = null;
    setDrop(null);
  }

  function clear() {
    clearDrop();
    setDrag(null);
  }

  useEffect(() => {
    if (!drag) return;

    const allow = (e: globalThis.DragEvent) => {
      if (!pending.current) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    };

    const commit = (e: globalThis.DragEvent) => {
      if (!pending.current) return;
      e.preventDefault();
      const run = pending.current;
      pending.current = null;
      setDrag(null);
      setDrop(null);
      run();
    };

    window.addEventListener("dragover", allow);
    window.addEventListener("drop", commit);
    return () => {
      window.removeEventListener("dragover", allow);
      window.removeEventListener("drop", commit);
    };
  }, [drag]);

  function makeDrag(
    scope: string,
    id: string,
    index: number,
    onMove: (fromId: string, toIndex: number) => void,
    listIds: string[],
  ): DragHandlers {
    return {
      dragging: drag?.scope === scope && drag.id === id,
      dropEdge: drop?.scope === scope && drop.id === id ? drop.edge : undefined,
      onDragStart(e) {
        e.stopPropagation();
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", id);
        pending.current = null;
        setDrag({ scope, id });
      },
      onDragOver(e) {
        if (!drag || drag.scope !== scope) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = "move";

        const from = listIds.indexOf(drag.id);
        if (drag.id === id || from < 0) return clearDrop();

        const edge = dropEdgeFor(from, index, e.clientY, e.currentTarget.getBoundingClientRect());
        const to = targetDropIndex(from, index, edge);
        if (to === from) return clearDrop();

        pending.current = () => onMove(drag.id, to);
        setDrop((prev) =>
          prev?.scope === scope && prev.id === id && prev.edge === edge
            ? prev
            : { scope, id, edge },
        );
      },
      onDrop(e) {
        if (!drag || drag.scope !== scope) return;
        e.preventDefault();
        e.stopPropagation();
        if (drag.id === id) {
          clear();
          return;
        }

        const commit = pending.current;
        clear();
        commit?.();
      },
      onDragEnd() {
        const commit = pending.current;
        clear();
        commit?.();
      },
    };
  }

  function makeEndDrop(
    scope: string,
    listIds: string[],
    onMove: (fromId: string, toIndex: number) => void,
  ) {
    const lastId = listIds.at(-1);
    return {
      onDragOver(e: DragEvent) {
        if (!drag || drag.scope !== scope || !lastId) return;
        const lastRect = e.currentTarget.lastElementChild?.getBoundingClientRect();
        if (!lastRect || e.clientY < lastRect.bottom) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        if (drag.id === lastId) return clearDrop();
        pending.current = () => onMove(drag.id, listIds.length - 1);
        setDrop((prev) =>
          prev?.scope === scope && prev.id === lastId && prev.edge === "after"
            ? prev
            : { scope, id: lastId, edge: "after" },
        );
      },
      onDrop(e: DragEvent) {
        if (!drag || drag.scope !== scope || !lastId || drag.id === lastId) return;
        e.preventDefault();
        const commit = pending.current;
        clear();
        commit?.();
      },
    };
  }

  return { makeDrag, makeEndDrop };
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
    <ul className={s.treeList} onDragOver={endDrop.onDragOver} onDrop={endDrop.onDrop}>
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
    <div className={s.tree}>
      <h2>
        Decorations
        {!empty && (
          <span className={s.treeActions}>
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
            <IconButton
              quiet
              active={adding}
              title={adding ? "Cancel adding" : "Add decoration"}
              onClick={() => setAdding((v) => !v)}
            >
              {adding ? <IconClose size={14} /> : <IconPlus size={14} />}
            </IconButton>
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
