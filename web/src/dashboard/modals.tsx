import styles from "./modals.module.css";
import { IconButton } from "./ui/controls.js";
import { IconClose } from "./ui/icons.js";

const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform);
const MOD = IS_MAC ? "⌘" : "Ctrl";

const SHORTCUTS: ReadonlyArray<readonly [string, string]> = [
  ["Play / Pause animation", "Space"],
  ["Undo", `${MOD} + Z`],
  ["Redo", `${MOD} + Shift + Z`],
  ["Delete selected element", "Delete"],
  ["Multi-select in list", `${MOD} + Click`],
  ["Fine slider drag", "Shift + Drag"],
  ["Reset slider to default", "Double-Click"],
  ["Bypass stage snap", "Alt + Drag"],
  ["Remove path vertex", "Right-Click"],
  ["Toggle shortcuts", "?"],
];

export function KeysModal({ onClose }: { onClose: () => void }) {
  return (
    <div className={styles.backdrop}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
        className={styles.dialog}
      >
        <div className={styles.header}>
          <h2 className={styles.title}>Keyboard Shortcuts</h2>
          <IconButton title="Close (Esc)" onClick={onClose}>
            <IconClose size={15} />
          </IconButton>
        </div>
        <ul className={styles.list}>
          {SHORTCUTS.map(([label, keys]) => (
            <li key={label} className={styles.item}>
              <span>{label}</span>
              <kbd className={styles.kbd}>{keys}</kbd>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function UrlModal({ url, onClose }: { url: string; onClose: () => void }) {
  return (
    <div className={styles.backdrop}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="OBS Browser Source URL"
        className={styles.dialog}
      >
        <div className={styles.header}>
          <h2 className={styles.title}>OBS Browser Source URL</h2>
          <IconButton title="Close (Esc)" onClick={onClose}>
            <IconClose size={15} />
          </IconButton>
        </div>
        <textarea
          readOnly
          className={styles.urlBox}
          value={url}
          onFocus={(e) => e.currentTarget.select()}
        />
      </div>
    </div>
  );
}
