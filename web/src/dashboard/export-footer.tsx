import type { FramePads, StageSize } from "@tinsl/shared";
import styles from "./export-footer.module.css";
import { IconButton } from "./ui/icon-button.js";
import { ICON_SIZE, IconAlert, IconCopy, IconDownload, IconRedo, IconUndo } from "./ui/icons.js";

export interface ExportFooterProps {
  size: StageSize;
  pads: FramePads;
  hasLocalAssets: boolean;
  urlTooLong: boolean;
  canUndo: boolean;
  canRedo: boolean;
  copied: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onCopyUrl: () => void;
  onExportHtml: () => void;
}

export function ExportFooter({
  size,
  pads,
  hasLocalAssets,
  urlTooLong,
  canUndo,
  canRedo,
  copied,
  onUndo,
  onRedo,
  onCopyUrl,
  onExportHtml,
}: ExportFooterProps) {
  const [pt, pr, pb, pl] = pads;
  const obsW = size.w + pl + pr;
  const obsH = size.h + pt + pb;
  const hasPads = pt > 0 || pr > 0 || pb > 0 || pl > 0;

  return (
    <footer className={styles.footer}>
      <div className={styles.metaRow}>
        <div className={styles.sizeInfo}>
          <span className={styles.obsSize}>
            OBS size: {obsW} × {obsH}
          </span>
          {hasPads ? (
            <span className={styles.padHint}>
              Pad T{pt} R{pr} B{pb} L{pl}
            </span>
          ) : null}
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

      {hasLocalAssets ? (
        <div className={styles.warning}>
          <IconAlert size={ICON_SIZE.sm} />
          <span>Local images aren&apos;t in the URL. Use HTML export for OBS.</span>
        </div>
      ) : urlTooLong ? (
        <div className={styles.warning}>
          <IconAlert size={ICON_SIZE.sm} />
          <span>URL exceeds 4000 chars. Use HTML export if OBS clips it.</span>
        </div>
      ) : null}

      <div className={styles.actionsRow}>
        <button
          type="button"
          className={hasLocalAssets || urlTooLong ? styles.htmlBtn : styles.ctaBtn}
          disabled={hasLocalAssets || urlTooLong}
          onClick={onCopyUrl}
        >
          <IconCopy size={ICON_SIZE.sm} />
          <span>{copied ? "Copied!" : "Copy OBS URL"}</span>
        </button>
        <button
          type="button"
          className={hasLocalAssets || urlTooLong ? styles.ctaBtn : styles.htmlBtn}
          onClick={onExportHtml}
        >
          <IconDownload size={ICON_SIZE.sm} />
          <span>HTML</span>
        </button>
      </div>
    </footer>
  );
}
