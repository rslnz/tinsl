import type { WidgetKind } from "@tinsl/shared";
import styles from "./dashboard-page.module.css";
import { IconButton } from "./ui/icon-button.js";
import {
  ICON_SIZE,
  IconCloudSnow,
  IconKeyboard,
  IconRedo,
  IconSparkles,
  IconUndo,
} from "./ui/icons.js";

export interface TopbarProps {
  activeTab: WidgetKind;
  canUndo: boolean;
  canRedo: boolean;
  onSelectTab: (tab: WidgetKind) => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenKeys: () => void;
}

export function Topbar({
  activeTab,
  canUndo,
  canRedo,
  onSelectTab,
  onUndo,
  onRedo,
  onOpenKeys,
}: TopbarProps) {
  return (
    <header className={styles.topbar}>
      <div className={styles.brandGroup}>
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
        <nav className={styles.tabs} aria-label="Widgets">
          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === "decor" ? styles.tabBtnActive : ""}`}
            onClick={() => onSelectTab("decor")}
          >
            <IconSparkles size={ICON_SIZE.sm} />
            <span>Decor</span>
          </button>
          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === "snow" ? styles.tabBtnActive : ""}`}
            onClick={() => onSelectTab("snow")}
          >
            <IconCloudSnow size={ICON_SIZE.sm} />
            <span>Atmosphere</span>
          </button>
        </nav>
      </div>

      <div className={styles.topbarActions}>
        <IconButton title="Undo (Cmd/Ctrl+Z)" disabled={!canUndo} onClick={onUndo}>
          <IconUndo size={ICON_SIZE.sm} />
        </IconButton>
        <IconButton title="Redo (Cmd/Ctrl+Shift+Z)" disabled={!canRedo} onClick={onRedo}>
          <IconRedo size={ICON_SIZE.sm} />
        </IconButton>
        <span className={styles.topbarDivider} aria-hidden="true" />
        <IconButton title="Keyboard shortcuts (?)" onClick={onOpenKeys}>
          <IconKeyboard size={ICON_SIZE.sm} />
        </IconButton>
      </div>
    </header>
  );
}
