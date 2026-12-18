import { useState } from "react";
import { decorationName, type Placement } from "../../../shared/scene/scene.js";
import { IconButton } from "../../ui/icon-button.js";
import {
  IconArrowDown,
  IconArrowUp,
  IconEye,
  IconEyeOff,
  IconMore,
  IconTrash,
} from "../../ui/icons.js";
import { popoverStyles as menu, Popover } from "../../ui/popover.js";
import { Action } from "../action.js";
import { icons } from "../inspector/panels.js";
import { useScenes } from "../scene-context.js";
import type { Session } from "../session.js";
import type { Studio } from "../use-studio.js";
import { DecorationActions } from "./decoration-actions.js";
import { LevelMenu } from "./level-menu.js";
import s from "./source-tree.module.css";
import type { DragHandlers } from "./use-list-reorder.js";

export interface OrderActions {
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
}

export function OrderMenu({ order, close }: { order: OrderActions; close: () => void }) {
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
      onBack={submenu ? () => showSubmenu(null) : undefined}
      onDismiss={() => showSubmenu(null)}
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

export function DecorationRow({
  item,
  studio,
  session,
  inspect,
  order,
  drag,
}: {
  item: Placement;
  studio: Studio;
  session: Session;
  inspect: () => void;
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
