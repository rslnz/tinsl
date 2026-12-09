import type { EffectType } from "@tinsl/shared";
import type { PasteScope } from "../state/editor-store.js";
import { IconButton } from "../ui/icon-button.js";
import { ICON_SIZE, IconCopy, IconPaste } from "../ui/icons.js";
import { Popover, popoverStyles } from "../ui/popover.js";
import styles from "./inspectors.module.css";

export interface CopyPasteActionsProps {
  effectType?: EffectType;
  hasClipboard: boolean;
  onCopy: () => void;
  onPaste: (scope: PasteScope) => void;
}

const GARLAND_PASTE_OPTIONS: ReadonlyArray<readonly [PasteScope, string]> = [
  ["all", "Paste All"],
  ["style", "Style Only"],
  ["bulbs", "Bulbs Only"],
  ["palette", "Palette Only"],
  ["wire", "Wire & Sag"],
  ["curtain", "Curtain"],
  ["blink", "Glow & Animation"],
];

const WINTER_PASTE_OPTIONS: ReadonlyArray<readonly [PasteScope, string]> = [
  ["all", "Paste All"],
  ["winterShape", "Shape Only"],
  ["winterColor", "Color & Seed"],
];

export function CopyPasteActions({
  effectType = "garland",
  hasClipboard,
  onCopy,
  onPaste,
}: CopyPasteActionsProps) {
  const options =
    effectType === "cap" || effectType === "icicles" ? WINTER_PASTE_OPTIONS : GARLAND_PASTE_OPTIONS;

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
              {options.map(([scope, label]) => (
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
