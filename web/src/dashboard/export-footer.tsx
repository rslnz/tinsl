import type { FramePads, StageSize } from "@tinsl/shared";
import styles from "./export-footer.module.css";
import { ICON_SIZE, IconAlert, IconCopy, IconDownload } from "./ui/icons.js";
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
        <div className={styles.copyWrap}>
          {copyDisabledReason ? (
            <div className={styles.tooltip} role="tooltip">
              <IconAlert size={ICON_SIZE.xs} />
              <span>{copyDisabledReason}</span>
            </div>
          ) : null}
          <button
            type="button"
            className={styles.htmlBtn}
            disabled={copyDisabled}
            onClick={onCopyUrl}
          >
            <IconCopy size={ICON_SIZE.sm} />
            <span>{copied ? "Copied!" : "Copy OBS URL"}</span>
          </button>
        </div>
        <button type="button" className={styles.htmlBtn} onClick={onExportHtml}>
          <IconDownload size={ICON_SIZE.sm} />
          <span>Export HTML</span>
        </button>
      </div>
    </footer>
  );
}
