import styles from "./keys-modal.module.css";
import { Modal } from "./ui/modal.js";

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
    <Modal title="Keyboard Shortcuts" onClose={onClose}>
      <ul className={styles.list}>
        {SHORTCUTS.map(([label, keys]) => (
          <li key={label} className={styles.item}>
            <span>{label}</span>
            <kbd className={styles.kbd}>{keys}</kbd>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
