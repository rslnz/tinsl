import type { EditorWidget, WidgetKind } from "@tinsl/shared";
import { useLayoutEffect, useRef, useState } from "react";
import { scrollListItem } from "./scroll-list-item.js";
import { SidebarSectionHeader } from "./sidebar-section-header.js";
import {
  loadWidgetListHeight,
  loadWidgetsCollapsed,
  saveWidgetsCollapsed,
} from "./state/ui-prefs.js";
import buttonStyles from "./ui/button.module.css";
import {
  ICON_SIZE,
  IconCloudSnow,
  IconCopy,
  IconEdit,
  IconMore,
  IconPlus,
  IconSparkles,
  IconTrash,
} from "./ui/icons.js";
import listStyles from "./ui/list.module.css";
import { Popover, popoverStyles } from "./ui/popover.js";
import type { WidgetCommands } from "./use-widget-commands.js";
import styles from "./widget-list.module.css";
import { WidgetListResize } from "./widget-list-resize.js";

interface WidgetListProps {
  widgets: readonly EditorWidget[];
  activeWidgetId: string;
  canDelete: boolean;
  commands: WidgetCommands;
}

const WIDGET_KINDS = {
  decor: { label: "Decor", Icon: IconSparkles },
  snow: { label: "Atmosphere", Icon: IconCloudSnow },
};

const WIDGET_ORDER: readonly WidgetKind[] = ["decor", "snow"];

function AddWidgetMenu({ onAdd }: { onAdd: (kind: WidgetKind) => void }) {
  return (
    <Popover
      trigger={<IconPlus size={ICON_SIZE.xs} />}
      triggerClassName={buttonStyles.compact}
      triggerIcon
      triggerQuiet
      triggerLabel="Add widget"
    >
      {(close) =>
        WIDGET_ORDER.map((kind) => {
          const { label, Icon } = WIDGET_KINDS[kind];

          return (
            <button
              key={kind}
              type="button"
              className={popoverStyles.item}
              onClick={() => {
                onAdd(kind);
                close();
              }}
            >
              <span>{label}</span>
              <Icon size={ICON_SIZE.sm} />
            </button>
          );
        })
      }
    </Popover>
  );
}

function WidgetOptions({ commands, canDelete }: { commands: WidgetCommands; canDelete: boolean }) {
  return (
    <Popover
      trigger={<IconMore size={ICON_SIZE.sm} />}
      triggerIcon
      triggerQuiet
      triggerLabel="Widget options"
      align="left"
    >
      {(close) => (
        <>
          <button
            type="button"
            className={popoverStyles.item}
            onClick={() => {
              close();
              commands.rename();
            }}
          >
            <span>Rename widget</span>
            <IconEdit size={ICON_SIZE.sm} />
          </button>
          <button
            type="button"
            className={popoverStyles.item}
            onClick={() => {
              close();
              commands.duplicate();
            }}
          >
            <span>Duplicate widget</span>
            <IconCopy size={ICON_SIZE.sm} />
          </button>
          <button
            type="button"
            className={`${popoverStyles.item} ${popoverStyles.itemDanger}`}
            disabled={!canDelete}
            title={canDelete ? undefined : "Keep at least one widget in the project"}
            onClick={() => {
              close();
              commands.remove();
            }}
          >
            <span>Delete widget</span>
            <IconTrash size={ICON_SIZE.sm} />
          </button>
        </>
      )}
    </Popover>
  );
}

interface WidgetRowProps {
  widget: EditorWidget;
  selected: boolean;
  canDelete: boolean;
  commands: WidgetCommands;
}

function WidgetRow({ widget, selected, canDelete, commands }: WidgetRowProps) {
  const { id, name, config } = widget;
  const { label, Icon } = WIDGET_KINDS[config.type === "snow" ? "snow" : "decor"];

  return (
    <div className={`${styles.row} ${listStyles.selectable}`} data-selected={selected}>
      <button
        type="button"
        title={`${name} · ${label}`}
        data-widget-id={id}
        aria-pressed={selected}
        className={styles.select}
        onClick={() => commands.select(id)}
      >
        <Icon size={ICON_SIZE.sm} />
        <span>{name}</span>
      </button>
      {selected && <WidgetOptions commands={commands} canDelete={canDelete} />}
    </div>
  );
}

export function WidgetList({ widgets, activeWidgetId, canDelete, commands }: WidgetListProps) {
  const list = useRef<HTMLElement>(null);
  const [height, setHeight] = useState(loadWidgetListHeight);
  const [collapsed, setCollapsed] = useState(loadWidgetsCollapsed);

  useLayoutEffect(() => {
    const current = list.current;
    if (collapsed || !current) return;

    const selected = current.querySelector(`[data-widget-id="${CSS.escape(activeWidgetId)}"]`);
    if (selected) scrollListItem(current, selected);
  }, [activeWidgetId, collapsed]);

  function setWidgetsCollapsed(next: boolean): void {
    setCollapsed(next);
    saveWidgetsCollapsed(next);
  }

  return (
    <section className={styles.section} aria-label="Widgets" data-expanded={!collapsed}>
      <SidebarSectionHeader
        title="Widgets"
        expanded={!collapsed}
        onToggle={() => setWidgetsCollapsed(!collapsed)}
        contentId="widget-list"
      >
        <AddWidgetMenu
          onAdd={(kind) => {
            setWidgetsCollapsed(false);
            commands.add(kind);
          }}
        />
      </SidebarSectionHeader>
      {!collapsed && (
        <>
          <nav
            id="widget-list"
            ref={list}
            className={`${styles.list} ${listStyles.scrollable}`}
            aria-label="Widgets"
            style={height === undefined ? undefined : { height, maxHeight: height }}
          >
            {widgets.map((widget) => (
              <WidgetRow
                key={widget.id}
                widget={widget}
                selected={widget.id === activeWidgetId}
                canDelete={canDelete}
                commands={commands}
              />
            ))}
          </nav>
          <WidgetListResize
            height={height}
            onResize={setHeight}
            measureHeight={() => list.current?.offsetHeight ?? 208}
          />
        </>
      )}
    </section>
  );
}
