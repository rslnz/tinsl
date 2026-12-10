import type { EditorWidget } from "@tinsl/shared";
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
  widgets: EditorWidget[];
  activeWidgetId: string;
  canUndo: boolean;
  canRedo: boolean;
  onSelectWidget: (id: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenKeys: () => void;
}

export function Topbar({
  widgets,
  activeWidgetId,
  canUndo,
  canRedo,
  onSelectWidget,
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
          {widgets.map(({ id, name, config }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === activeWidgetId}
              className={`${styles.tabBtn} ${id === activeWidgetId ? styles.tabBtnActive : ""}`}
              onClick={() => onSelectWidget(id)}
            >
              {config.type === "snow" ? (
                <IconCloudSnow size={ICON_SIZE.sm} />
              ) : (
                <IconSparkles size={ICON_SIZE.sm} />
              )}
              <span>{name}</span>
            </button>
          ))}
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
