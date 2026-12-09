import type { FramePads, StageSize } from "@tinsl/shared";
import styles from "./export-footer.module.css";
import { IconButton } from "./ui/icon-button.js";
import { ICON_SIZE, IconAlert, IconCopy, IconDownload, IconRedo, IconUndo } from "./ui/icons.js";
import { Switch } from "./ui/switch.js";

export interface ExportFooterProps {
  size: StageSize;
  pads: FramePads;
  showOverflowToggle: boolean;
  allowOverflow: boolean;
  hasLocalAssets: boolean;
  urlTooLong: boolean;
  canUndo: boolean;
  canRedo: boolean;
  copied: boolean;
  onChangeAllowOverflow: (allowOverflow: boolean) => void;
  onUndo: () => void;
  onRedo: () => void;
  onCopyUrl: () => void;
  onExportHtml: () => void;
}

export function ExportFooter({
  size,
  pads,
  showOverflowToggle,
  allowOverflow,
  hasLocalAssets,
  urlTooLong,
  canUndo,
  canRedo,
  copied,
  onChangeAllowOverflow,
  onUndo,
  onRedo,
  onCopyUrl,
  onExportHtml,
}: ExportFooterProps) {
  const [pt, pr, pb, pl] = pads;
  const obsW = size.w + pl + pr;
  const obsH = size.h + pt + pb;
  const copyDisabledReason = hasLocalAssets
    ? "Local images aren't stored in the URL. Use HTML export for OBS."
    : urlTooLong
      ? "URL exceeds 4000 chars — long links don't work reliably in OBS. Use HTML export instead."
      : null;
  const copyDisabled = Boolean(copyDisabledReason);

  return (
    <footer className={styles.footer}>
      {showOverflowToggle ? (
        <div className={styles.overflowRow}>
          <span
            className={styles.overflowLabel}
            title="Expand OBS Browser Source beyond canvas size so edge glow and bulbs aren't clipped (useful for webcam frames)"
          >
            Allow edge overflow
          </span>
          <Switch
            checked={allowOverflow}
            label="Allow edge overflow"
            onChange={onChangeAllowOverflow}
          />
        </div>
      ) : null}

      <div className={styles.metaRow}>
        <div className={styles.sizeInfo}>
          <span className={styles.obsSize}>
            OBS size: {obsW} × {obsH}
          </span>
        </div>
        <div className={styles.historyBtns}>
          <IconButton title="Undo (Cmd/Ctrl+Z)" disabled={!canUndo} onClick={onUndo}>
            <IconUndo size={ICON_SIZE.sm} />
          </IconButton>
          <IconButton title="Redo (Cmd/Ctrl+Shift+Z)" disabled={!canRedo} onClick={onRedo}>
            <IconRedo size={ICON_SIZE.sm} />
          </IconButton>
        </div>
      </div>

      <div className={styles.actionsRow}>
        <div className={copyDisabled ? styles.copyWrapSecondary : styles.copyWrapPrimary}>
          {copyDisabledReason ? (
            <div className={styles.tooltip} role="tooltip">
              <IconAlert size={ICON_SIZE.xs} />
              <span>{copyDisabledReason}</span>
            </div>
          ) : null}
          <button
            type="button"
            className={copyDisabled ? styles.htmlBtn : styles.ctaBtn}
            disabled={copyDisabled}
            onClick={onCopyUrl}
          >
            <IconCopy size={ICON_SIZE.sm} />
            <span>{copied ? "Copied!" : "Copy OBS URL"}</span>
          </button>
        </div>
        <button
          type="button"
          className={copyDisabled ? styles.ctaBtn : styles.htmlBtn}
          onClick={onExportHtml}
        >
          <IconDownload size={ICON_SIZE.sm} />
          <span>HTML</span>
        </button>
      </div>
    </footer>
  );
}
