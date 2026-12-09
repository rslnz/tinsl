import type { WidgetKind } from "@tinsl/shared";
import styles from "./dashboard-page.module.css";
import { IconButton } from "./ui/icon-button.js";
import { ICON_SIZE, IconCloudSnow, IconKeyboard, IconSparkles } from "./ui/icons.js";

export interface TopbarProps {
  activeTab: WidgetKind;
  onSelectTab: (tab: WidgetKind) => void;
  onOpenKeys: () => void;
}

export function Topbar({ activeTab, onSelectTab, onOpenKeys }: TopbarProps) {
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
            <path d="M12 2l1.9 6.1L20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.9L12 2z" />
          </svg>
          <span className={styles.wordmark}>tinsl</span>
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

      <IconButton title="Keyboard shortcuts (?)" onClick={onOpenKeys}>
        <IconKeyboard size={ICON_SIZE.sm} />
      </IconButton>
    </header>
  );
}
