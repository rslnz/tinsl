import type { FramePads, StageSize } from "@tinsl/shared";
import styles from "./export-footer.module.css";
import { ICON_SIZE, IconChevronDown, IconCopy, IconDownload } from "./ui/icons.js";
import { Popover, popoverStyles } from "./ui/popover.js";
import { Switch } from "./ui/switch.js";

export interface ExportFooterProps {
  onConnectObs: () => void;
  obsStatus: string;
  obsError: string;
  size: StageSize;
  pads: FramePads;
  showOverflowToggle: boolean;
  allowOverflow: boolean;
  hasLocalAssets: boolean;
  urlTooLong: boolean;
  copied: boolean;
  onChangeAllowOverflow: (allowOverflow: boolean) => void;
  onCopyUrl: () => void;
  onExportHtml: () => void;
}

export function ExportFooter({
  onConnectObs,
  obsStatus,
  obsError,
  size,
  pads,
  showOverflowToggle,
  allowOverflow,
  hasLocalAssets,
  urlTooLong,
  copied,
  onChangeAllowOverflow,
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
        <span className={styles.obsSize}>
          OBS size: {obsW} × {obsH}
        </span>
      </div>

      {obsStatus || obsError ? (
        <div className={styles.obsStatus} role="status">
          {obsError || obsStatus}
        </div>
      ) : null}
      <div className={styles.actionsRow}>
        <button type="button" className={styles.ctaBtn} onClick={onConnectObs}>
          {obsStatus ? "Manage OBS connection" : "Connect OBS"}
        </button>
        <Popover
          trigger={<IconChevronDown size={ICON_SIZE.sm} />}
          triggerClassName={styles.exportTrigger}
          triggerLabel="Export options"
        >
          {(close) => (
            <>
              <button
                type="button"
                className={popoverStyles.item}
                disabled={Boolean(copyDisabledReason)}
                onClick={onCopyUrl}
              >
                <span>{copied ? "Copied!" : "Copy OBS URL"}</span>
                <IconCopy size={ICON_SIZE.sm} />
              </button>
              {copyDisabledReason ? (
                <p className={styles.exportNote}>{copyDisabledReason}</p>
              ) : null}
              <button
                type="button"
                className={popoverStyles.item}
                onClick={() => {
                  onExportHtml();
                  close();
                }}
              >
                <span>Export HTML</span>
                <IconDownload size={ICON_SIZE.sm} />
              </button>
            </>
          )}
        </Popover>
      </div>
    </footer>
  );
}
