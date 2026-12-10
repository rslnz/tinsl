import styles from "./export-footer.module.css";
import type { ObsAction } from "./obs/obs-action.js";
import { Button } from "./ui/button.js";
import { ICON_SIZE, IconChevronDown, IconDownload, IconLink } from "./ui/icons.js";
import { Popover, popoverStyles } from "./ui/popover.js";

export interface ExportFooterProps {
  onConnectObs: () => void;
  obsAction: ObsAction;
  hasLocalAssets: boolean;
  urlTooLong: boolean;
  copied: boolean;
  onCopyUrl: () => void;
  onExportHtml: () => void;
}

function CopyObsUrl({
  disabledReason,
  copied,
  onCopy,
}: {
  disabledReason: string | null;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <button
      type="button"
      className={popoverStyles.item}
      aria-disabled={disabledReason ? true : undefined}
      title={disabledReason ?? undefined}
      onClick={() => {
        if (!disabledReason) onCopy();
      }}
    >
      <span>{copied && !disabledReason ? "Copied!" : "Copy OBS URL"}</span>
      <IconLink size={ICON_SIZE.sm} />
    </button>
  );
}

function ObsActionButton({ action, onClick }: { action: ObsAction; onClick: () => void }) {
  return (
    <Button
      variant={action.label === "Add to OBS" ? "primary" : "neutral"}
      title={action.hint}
      onClick={onClick}
    >
      {action.indicator && (
        <span className={styles.indicator} data-state={action.indicator} aria-hidden="true" />
      )}
      {action.label}
    </Button>
  );
}

export function ExportFooter({
  onConnectObs,
  obsAction,
  hasLocalAssets,
  urlTooLong,
  copied,
  onCopyUrl,
  onExportHtml,
}: ExportFooterProps) {
  const copyDisabledReason = hasLocalAssets
    ? "Local images aren't stored in the URL. Use HTML export for OBS."
    : urlTooLong
      ? "URL exceeds 4000 chars — long links don't work reliably in OBS. Use HTML export instead."
      : null;

  return (
    <section className={styles.footer} aria-label="Widget output">
      <div className={styles.actionsRow}>
        <ObsActionButton action={obsAction} onClick={onConnectObs} />
        <Popover
          trigger={<IconChevronDown size={ICON_SIZE.sm} />}
          triggerIcon
          triggerLabel="Export options"
        >
          {(close) => (
            <>
              <CopyObsUrl disabledReason={copyDisabledReason} copied={copied} onCopy={onCopyUrl} />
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
    </section>
  );
}
