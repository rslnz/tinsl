import type { EditorAppState } from "../shared/index.js";
import { BackupMenu } from "./backup-menu.js";
import styles from "./dashboard-page.module.css";
import type { useObsConnection } from "./obs/use-obs-connection.js";
import { Button } from "./ui/button.js";
import { IconButton } from "./ui/icon-button.js";
import { ICON_SIZE, IconKeyboard, IconLink, IconMenu } from "./ui/icons.js";

export interface TopbarProps {
  app: EditorAppState;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  obsStatus: ReturnType<typeof useObsConnection>["status"];
  onOpenObsConnection: () => void;
  onOpenKeys: () => void;
}

export function Topbar({
  app,
  sidebarOpen,
  onToggleSidebar,
  obsStatus,
  onOpenObsConnection,
  onOpenKeys,
}: TopbarProps) {
  return (
    <header className={styles.topbar}>
      <div className={styles.brandGroup}>
        <IconButton
          title="Widget panel"
          quiet
          className={styles.sidebarToggle}
          aria-controls="dashboard-sidebar"
          aria-expanded={sidebarOpen}
          onClick={onToggleSidebar}
        >
          <IconMenu size={ICON_SIZE.md} />
        </IconButton>
        <div className={styles.brand}>
          <svg
            className={styles.brandMark}
            width={ICON_SIZE.md}
            height={ICON_SIZE.md}
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M12 3l2.1 6.9L21 12l-6.9 2.1L12 21l-2.1-6.9L3 12l6.9-2.1L12 3z" />
          </svg>
          <h1 className={styles.wordmark}>tinsl</h1>
        </div>
      </div>

      <div className={styles.topbarActions}>
        <Button
          quiet
          className={styles.obsConnection}
          aria-label="OBS connection"
          title={obsStatus === "connected" ? "OBS connection · Connected" : "OBS connection"}
          data-connected={obsStatus === "connected"}
          onClick={onOpenObsConnection}
        >
          <IconLink size={ICON_SIZE.sm} />
          <span className={styles.obsConnectionLabel}>OBS</span>
        </Button>
        <BackupMenu app={app} />
        <IconButton quiet title="Keyboard shortcuts (?)" onClick={onOpenKeys}>
          <IconKeyboard size={ICON_SIZE.sm} />
        </IconButton>
      </div>
    </header>
  );
}
