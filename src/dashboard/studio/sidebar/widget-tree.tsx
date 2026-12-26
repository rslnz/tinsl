import { useState } from "react";
import {
  custom,
  decorationName,
  isEmptyShape,
  type Placement,
  type Source,
  screen,
  sourceKey,
  sourceName,
} from "../../../shared/scene/scene.js";
import { useNavigationField } from "../../state/navigation.js";
import { Button } from "../../ui/button.js";
import { IconButton } from "../../ui/icon-button.js";
import { IconClose, IconPlus, IconTrash } from "../../ui/icons.js";
import { Actions, Modal } from "../../ui/modal.js";
import { MenuButton } from "../../ui/popover.js";
import { Action } from "../action.js";
import type { Session } from "../session.js";
import type { Studio } from "../use-studio.js";
import type { DecorationSession } from "./decoration-actions.js";
import { DecorationRow, type OrderActions } from "./decoration-row.js";
import { layerEntries, reorderEntries, reorderWithinShape } from "./layer-order.js";
import { DecorationPicker, ShapeGroup, shapeMeta } from "./shape-group.js";
import s from "./source-tree.module.css";
import { useListReorder } from "./use-list-reorder.js";

interface WidgetTreeProps {
  studio: Studio;
  session: DecorationSession & Pick<Session, "dock">;
  inspect: () => void;
  target?: Source;
  items?: Placement[];
}

function orderActions(index: number, count: number, move: (to: number) => void): OrderActions {
  return {
    canMoveUp: index > 0,
    canMoveDown: index < count - 1,
    onMoveUp: () => move(index - 1),
    onMoveDown: () => move(index + 1),
  };
}

function DecorationEntries({
  list,
  studio,
  session,
  inspect,
}: Pick<WidgetTreeProps, "studio" | "session" | "inspect"> & { list: Placement[] }) {
  const { makeDrag, makeEndDrop } = useListReorder();
  const entries = layerEntries(list);
  const topIds = entries.map((entry) => entry.id);

  function commitOrder(next: Placement[] | null) {
    if (!next) return;
    const scopedIds = new Set(list.map((item) => item.id));
    const kindCounts = new Map<string, number>();
    for (const item of list) {
      if (isEmptyShape(item)) continue;
      const k = studio.styles[item.style]?.kind ?? "lights";
      kindCounts.set(k, (kindCounts.get(k) ?? 0) + 1);
    }

    const stabilized = next.map((item) => {
      if (!scopedIds.has(item.id) || isEmptyShape(item) || item.name?.trim()) return item;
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

  const moveTop = (fromId: string, toIndex: number) =>
    commitOrder(reorderEntries(studio.project.items, entries, fromId, toIndex));

  const endDrop = makeEndDrop("top", topIds, moveTop);

  return (
    <ul className={s.treeList} {...endDrop}>
      {entries.map((entry, entryIndex) => {
        const topOrder = orderActions(entryIndex, entries.length, (to) => moveTop(entry.id, to));
        const topDrag = makeDrag("top", entry.id, entryIndex, moveTop, topIds);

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
        const childIds = entry.items.map((child) => child.id);
        const moveChild = (fromId: string, toIndex: number) =>
          commitOrder(
            reorderWithinShape(studio.project.items, entries, entry.contour, fromId, toIndex),
          );

        return (
          <ShapeGroup
            key={entry.contour}
            items={entry.items}
            label={meta.label}
            icon={meta.icon}
            studio={studio}
            session={session}
            inspect={inspect}
            order={topOrder}
            drag={topDrag}
            childOrder={(childIdx) =>
              orderActions(childIdx, entry.items.length, (to) =>
                moveChild(entry.items[childIdx]?.id ?? "", to),
              )
            }
            childDrag={(child, childIdx) =>
              makeDrag(entry.contour, child.id, childIdx, moveChild, childIds)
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
    studio.removeGroup(list);
    if (custom(target)) studio.target(screen);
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
              <MenuButton label="Decoration list options" title="More options">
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
              </MenuButton>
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
