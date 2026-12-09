import { useState } from "react";
import styles from "./keys-modal.module.css";
import { Modal } from "./ui/modal.js";
import { Segmented } from "./ui/segmented.js";

const DEFAULT_OS: "mac" | "win" =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform) ? "mac" : "win";

function getShortcuts(os: "mac" | "win"): ReadonlyArray<readonly [string, string]> {
  const mod = os === "mac" ? "⌘" : "Ctrl";
  const alt = os === "mac" ? "⌥" : "Alt";
  return [
    ["Play / Pause animation", "Space"],
    ["Undo", `${mod} + Z`],
    ["Redo", os === "mac" ? `${mod} + Shift + Z` : `${mod} + Y / Shift + Z`],
    ["Bring layer forward / backward", "] / ["],
    ["Multi-select lines", `${mod} / Shift + Click`],
    ["Box select on canvas", "Drag empty area"],
    ["Nudge selected (1px / 10px)", "Arrows / Shift + Arrows"],
    ["Group selected lines", `${mod} + G`],
    ["Ungroup lines", `${mod} + Shift + G`],
    ["Proportional group resize", "Shift + Drag"],
    ["Append path vertex", "Shift + Click"],
    ["Toggle sharp / smooth corner", "Double-Click vertex"],
    ["Delete selected element / vertex", "Delete / Backspace"],
    ["Disable snap while dragging", `${alt} + Drag`],
    ["Fine slider drag", "Shift + Drag"],
    ["Reset slider to default", "Double-Click slider"],
    ["Toggle shortcuts", "?"],
  ];
}

export function KeysModal({ onClose }: { onClose: () => void }) {
  const [os, setOs] = useState<"mac" | "win">(DEFAULT_OS);
  const shortcuts = getShortcuts(os);

  return (
    <Modal title="Keyboard Shortcuts" onClose={onClose}>
      <Segmented<"win" | "mac">
        value={os}
        options={[
          { value: "win", label: "Windows / Linux" },
          { value: "mac", label: "macOS" },
        ]}
        onChange={setOs}
      />
      <ul className={styles.list}>
        {shortcuts.map(([label, keys]) => (
          <li key={label} className={styles.item}>
            <span>{label}</span>
            <kbd className={styles.kbd}>{keys}</kbd>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
