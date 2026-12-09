import type { PasteScope } from "../state/editor-store.js";
import { IconButton } from "../ui/icon-button.js";
import { ICON_SIZE, IconCopy, IconPaste } from "../ui/icons.js";
import { Popover, popoverStyles } from "../ui/popover.js";
import styles from "./inspectors.module.css";

export interface CopyPasteActionsProps {
  hasClipboard: boolean;
  onCopy: () => void;
  onPaste: (scope: PasteScope) => void;
}

const PASTE_OPTIONS: ReadonlyArray<readonly [PasteScope, string]> = [
  ["all", "Paste All"],
  ["style", "Paste Style & Colors"],
  ["wire", "Paste Wire & Sag"],
  ["curtain", "Paste Curtain"],
  ["blink", "Paste Animation"],
];

export function CopyPasteActions({ hasClipboard, onCopy, onPaste }: CopyPasteActionsProps) {
  return (
    <div className={styles.headerActions}>
      <IconButton title="Copy effect settings" onClick={onCopy}>
        <IconCopy size={ICON_SIZE.sm} />
      </IconButton>
      {hasClipboard ? (
        <Popover
          trigger={
            <IconButton title="Paste settings">
              <IconPaste size={ICON_SIZE.sm} />
            </IconButton>
          }
        >
          {(close) => (
            <>
              {PASTE_OPTIONS.map(([scope, label]) => (
                <button
                  key={scope}
                  type="button"
                  className={popoverStyles.item}
                  onClick={() => {
                    onPaste(scope);
                    close();
                  }}
                >
                  {label}
                </button>
              ))}
            </>
          )}
        </Popover>
      ) : null}
    </div>
  );
}
