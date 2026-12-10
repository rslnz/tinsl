import type { ReactNode } from "react";
import type { EditorWidget } from "../shared/index.js";
import styles from "./dashboard-page.module.css";
import { IconButton } from "./ui/icon-button.js";
import { ICON_SIZE, IconClose } from "./ui/icons.js";
import type { WidgetCommands } from "./use-widget-commands.js";
import { WidgetList } from "./widget-list.js";
import { WidgetRemovedNotice } from "./widget-removed-notice.js";

interface DashboardSidebarProps {
  widgets: EditorWidget[];
  activeWidgetId: string;
  commands: WidgetCommands;
  open: boolean;
  onClose: () => void;
  deletedWidget?: EditorWidget;
  onRestoreDeleted: () => void;
  widgetOutput: ReactNode;
  children: ReactNode;
}

export function DashboardSidebar({
  widgets,
  activeWidgetId,
  commands,
  open,
  onClose,
  deletedWidget,
  onRestoreDeleted,
  widgetOutput,
  children,
}: DashboardSidebarProps) {
  return (
    <>
      {open && (
        <button
          type="button"
          className={styles.sidebarBackdrop}
          aria-label="Close widget panel"
          tabIndex={-1}
          onClick={onClose}
        />
      )}
      <aside
        id="dashboard-sidebar"
        aria-label="Widget panel"
        className={`${styles.sidebar} ${open ? styles.sidebarOpen : ""}`}
      >
        <div className={styles.sidebarClose}>
          <IconButton quiet title="Close widget panel" onClick={onClose}>
            <IconClose size={ICON_SIZE.sm} />
          </IconButton>
        </div>
        <div className={styles.sidebarBody}>
          <WidgetList
            widgets={widgets}
            activeWidgetId={activeWidgetId}
            commands={commands}
            canDelete={widgets.length > 1}
          />
          {children}
        </div>
        <div className={styles.sidebarFooter}>
          {widgetOutput}
          <div className={styles.sidebarNotifications}>
            {deletedWidget && (
              <WidgetRemovedNotice
                key={deletedWidget.id}
                name={deletedWidget.name}
                onRestore={onRestoreDeleted}
              />
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
