import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button } from "../../ui/button.js";
import { Help } from "../../ui/help.js";
import {
  IconDownload,
  IconDuplicate,
  IconEdit,
  IconMore,
  IconPlus,
  IconTrash,
} from "../../ui/icons.js";
import { Actions, Modal } from "../../ui/modal.js";
import { Popover } from "../../ui/popover.js";
import { Action } from "../action.js";
import { exportWidget } from "../persistence/quick-export.js";
import { type Widgets, widgetSize } from "../persistence/use-widgets.js";
import type { Session } from "../session.js";
import css from "./widget-picker.module.css";

type Props = { widgets: Widgets };

export const ActiveWidgetSize = createContext<
  import("../../../shared/geometry/obs-geometry.js").Video | undefined
>(undefined);

function taken(widgets: Widgets, name: string) {
  return (
    widgets.incompatible.some((entry) => entry.name === name) ||
    widgets.list.some((entry) => entry.id !== widgets.current?.id && entry.name === name)
  );
}

function selectName(input: HTMLInputElement | null) {
  input?.focus();
  input?.select();
}

function NameInput({ widgets, close }: Props & { close: () => void }) {
  const { name } = widgets;

  return (
    <input
      ref={selectName}
      className={css.inlineName}
      aria-label="Widget name"
      defaultValue={name}
      maxLength={48}
      onInput={(event) => event.currentTarget.setCustomValidity("")}
      onBlur={({ currentTarget }) => {
        const value = currentTarget.value.trim();
        if (value && name !== value && !taken(widgets, value)) widgets.rename(value);
        close();
      }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        const input = event.currentTarget;
        if (event.key === "Escape") {
          event.preventDefault();
          input.value = name;
          input.blur();
        }

        if (event.key !== "Enter") return;

        event.preventDefault();
        const value = input.value.trim();
        if (!value || taken(widgets, value)) {
          input.setCustomValidity(value ? "Name already in use" : "Enter a name");
          input.reportValidity();
          return;
        }

        input.blur();
      }}
    />
  );
}

export function DeleteWidget({ widgets }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState<string>();
  async function remove() {
    fail(undefined);
    setBusy(true);
    const result = await widgets.remove().catch(() => false);
    if (result === true) return;

    fail(
      result === "changed"
        ? "Widget changed in another tab. Reload before deleting."
        : "Couldn’t delete widget. Try again.",
    );
    setBusy(false);
  }

  const close = () => widgets.open(undefined);

  return (
    <Modal title="Delete widget" close={close} busy={busy} failure={error}>
      <p>
        Delete <strong>{widgets.name}</strong> and all its decorations?
      </p>
      <Actions cancel={close}>
        <Button data-confirm-danger onClick={remove}>
          <IconTrash size={15} /> Delete
        </Button>
      </Actions>
    </Modal>
  );
}

function WidgetOptions({
  session,
  index,
  active,
}: {
  session: Session;
  index: number;
  active: boolean;
}) {
  const { widgets } = session;
  const entry = widgets.list[index];
  const doc = entry?.history.last;
  const hasItems = Boolean(doc?.project.items.length);

  function trigger(op: "rename" | "delete") {
    if (!active) {
      if (!session.go("manual")) return;
      widgets.select(index);
    }

    widgets.open(op);
  }

  function duplicate() {
    if (!entry) return;
    if (!session.go("manual")) return;
    widgets.duplicate(entry);
  }

  function copyToScene() {
    if (!entry || !doc?.project.items.length) return;
    session.copyToScene(doc.project, entry.name);
  }

  return (
    <Popover
      triggerIcon
      triggerQuiet
      screenKey={`widget:${entry?.file.key}`}
      triggerLabel="Widget options"
      triggerTitle="Widget options"
      trigger={<IconMore size={15} />}
    >
      {(close) => (
        <>
          <Action
            icon={<IconEdit size={15} />}
            onClick={() => {
              close();
              trigger("rename");
            }}
          >
            Rename
          </Action>
          <Action
            icon={<IconDuplicate size={15} />}
            onClick={() => {
              close();
              duplicate();
            }}
          >
            Duplicate
          </Action>
          {entry && (
            <Action
              icon={<IconDownload />}
              onClick={() => {
                close();
                exportWidget(session, entry);
              }}
            >
              Export JSON
            </Action>
          )}
          {session.connected && session.video && hasItems && (
            <Action
              icon={<IconDuplicate size={15} />}
              onClick={() => {
                close();
                copyToScene();
              }}
            >
              Copy to scene…
            </Action>
          )}
          <Action
            danger
            icon={<IconTrash size={15} />}
            onClick={() => {
              close();
              trigger("delete");
            }}
          >
            Delete
          </Action>
        </>
      )}
    </Popover>
  );
}

function WidgetRow({ session, index }: { session: Session; index: number }) {
  const { widgets } = session;
  const entry = widgets.list[index];
  const live = useContext(ActiveWidgetSize);
  const active = session.screen === "manual" && entry === widgets.current;
  const doc = entry?.history.last;
  const current = active ? live : undefined;
  const size = useMemo(() => current ?? widgetSize(doc), [current, doc]);
  if (!entry) return null;

  const dimensions = (
    <small>
      {size.width} × {size.height}
    </small>
  );

  return (
    <div className={css.row} data-active={active}>
      {active && widgets.operation === "rename" ? (
        <div className={css.entry}>
          <NameInput widgets={widgets} close={() => widgets.open(undefined)} />
          {dimensions}
        </div>
      ) : (
        <button
          type="button"
          className={css.entry}
          aria-pressed={active}
          onDoubleClick={() => {
            if (active) widgets.open("rename");
          }}
          onClick={() => {
            if (session.go("manual") && !active) widgets.select(index);
          }}
        >
          <strong>{entry.name}</strong>
          {dimensions}
        </button>
      )}
      <WidgetOptions session={session} index={index} active={active} />
    </div>
  );
}

function WidgetRows({ session }: { session: Session }) {
  const { list, incompatible } = session.widgets;
  const rows = list.map((entry, index) => ({
    created: entry.created,
    row: <WidgetRow session={session} index={index} key={entry.id} />,
  }));
  for (const { key, name, created, problem } of incompatible) {
    rows.push({
      created,
      row: (
        <div key={key} className={css.row}>
          <div className={css.entry} data-disabled="">
            <strong>{name}</strong>
          </div>
          <Help warning label={`Why ${name} is unavailable`}>
            {problem}
          </Help>
        </div>
      ),
    });
  }

  if (incompatible.length) rows.sort((a, b) => a.created - b.created);
  return rows.map(({ row }) => row);
}

export function WidgetPicker({ session }: { session: Session }) {
  const { widgets, sidebar } = session;

  const list = useRef<HTMLDivElement>(null);
  const { widgetScroll } = sidebar;

  useLayoutEffect(() => {
    const node = list.current;
    if (!node) return;

    node.scrollTop = widgetScroll.current;
    const row = node.querySelector<HTMLElement>('[data-active="true"]');
    if (!row) return;

    const top = row.offsetTop;
    if (top < node.scrollTop) node.scrollTop = top;
    else if (top + row.offsetHeight > node.scrollTop + node.clientHeight)
      node.scrollTop = top + row.offsetHeight - node.clientHeight;
  }, [widgetScroll]);

  function create() {
    if (!session.go("manual")) return;

    widgets.add();
  }

  if (!widgets.list.length && !widgets.incompatible.length)
    return (
      <Button quiet className={css.create} onClick={create}>
        <IconPlus size={16} />
        New widget
      </Button>
    );

  return (
    <>
      <h2>
        Widgets
        <Button quiet iconOnly aria-label="New widget" title="New widget" onClick={create}>
          <IconPlus size={16} />
        </Button>
      </h2>
      <div
        ref={list}
        className={css.list}
        onScroll={(event) => {
          widgetScroll.current = event.currentTarget.scrollTop;
        }}
      >
        <WidgetRows session={session} />
      </div>
    </>
  );
}
