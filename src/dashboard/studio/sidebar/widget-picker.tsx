import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { Button } from "../../ui/button.js";
import { Help } from "../../ui/help.js";
import {
  IconDownload,
  IconDuplicate,
  IconEdit,
  IconPlus,
  IconTrash,
  IconUpload,
} from "../../ui/icons.js";
import { Actions, Modal } from "../../ui/modal.js";
import { MenuButton } from "../../ui/popover.js";
import { Action } from "../action.js";
import { InlineNameInput } from "../decoration-name.js";
import { importWidgetsFile } from "../persistence/import-project.js";
import { exportAllWidgets, exportWidget } from "../persistence/quick-export.js";
import { type Widgets, widgetSize } from "../persistence/use-widgets.js";
import type { Session } from "../session.js";
import type { Studio } from "../use-studio.js";
import css from "./widget-picker.module.css";

type Props = { widgets: Widgets };

export const ActiveWidgetSize = createContext<Video | undefined>(undefined);

function taken(widgets: Widgets, name: string) {
  return (
    widgets.incompatible.some((entry) => entry.name === name) ||
    widgets.list.some((entry) => entry.id !== widgets.current?.id && entry.name === name)
  );
}

function NameInput({ widgets, close }: Props & { close: () => void }) {
  const { name } = widgets;

  return (
    <InlineNameInput
      initial={name}
      label="Widget name"
      className={css.inlineName}
      validate={(value) =>
        !value ? "Enter a name" : taken(widgets, value) ? "Name already in use" : ""
      }
      onCommit={(value) => {
        if (value !== name) widgets.rename(value);
      }}
      onDone={close}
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
    <MenuButton screenKey={`widget:${entry?.file.key}`} label="Widget options" focusOptions={false}>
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
    </MenuButton>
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

export function WidgetPicker({ session, studio }: { session: Session; studio?: Studio }) {
  const { widgets, sidebar } = session;

  const list = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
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

  const isEmpty = !widgets.list.length && !widgets.incompatible.length;

  return (
    <>
      <h2>
        Widgets
        <span className={css.actions}>
          <Button quiet iconOnly aria-label="New widget" title="New widget" onClick={create}>
            <IconPlus size={16} />
          </Button>
          <MenuButton label="Widget project" title="Export or import widgets">
            {(close) => (
              <>
                <Action
                  icon={<IconDownload />}
                  disabled={!widgets.list.length}
                  onClick={() => {
                    close();
                    exportAllWidgets(session);
                  }}
                >
                  Export all
                </Action>
                <Action
                  icon={<IconUpload />}
                  onClick={() => {
                    close();
                    fileInput.current?.click();
                  }}
                >
                  Import…
                </Action>
              </>
            )}
          </MenuButton>
        </span>
      </h2>
      {isEmpty ? (
        <Button quiet className={css.create} onClick={create}>
          <IconPlus size={16} />
          New widget
        </Button>
      ) : (
        <div
          ref={list}
          className={css.list}
          onScroll={(event) => {
            widgetScroll.current = event.currentTarget.scrollTop;
          }}
        >
          <WidgetRows session={session} />
        </div>
      )}
      <input
        hidden
        ref={fileInput}
        type="file"
        accept=".json"
        onChange={({ currentTarget }) => {
          const file = currentTarget.files?.[0];
          currentTarget.value = "";
          if (file)
            void importWidgetsFile(file, session, studio, () => !!currentTarget.isConnected);
        }}
      />
    </>
  );
}
