import type { EditorAppState, FramePads, StageSize } from "@tinsl/shared";
import { type ChangeEvent, useRef, useState } from "react";
import styles from "./export-footer.module.css";
import { downloadProject, restoreProject } from "./state/project-backup.js";
import { ICON_SIZE, IconChevronDown, IconCopy, IconDownload } from "./ui/icons.js";
import { Popover, popoverStyles } from "./ui/popover.js";
import { Switch } from "./ui/switch.js";

export interface ExportFooterProps {
  project: EditorAppState;
  onConnectObs: () => void;
  obsStatus: string;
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
  project,
  onConnectObs,
  obsStatus,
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

  const importInput = useRef<HTMLInputElement>(null);
  const [backupError, setBackupError] = useState("");

  async function importProject(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || !window.confirm("Replace the current project with this backup?")) return;

    try {
      await restoreProject(file);
      location.reload();
    } catch (cause) {
      setBackupError(cause instanceof Error ? cause.message : "Unable to restore project");
    }
  }

  return (
    <footer className={styles.footer}>
      <input
        hidden
        ref={importInput}
        type="file"
        accept=".json,application/json"
        onChange={(event) => void importProject(event)}
      />
      {backupError && <p role="alert">{backupError}</p>}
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

      {obsStatus ? (
        <div className={styles.obsStatus} role="status">
          {obsStatus}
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
              <button
                type="button"
                className={popoverStyles.item}
                onClick={() => {
                  close();
                  setBackupError("");

                  void downloadProject(project).catch((cause: unknown) =>
                    setBackupError(
                      cause instanceof Error ? cause.message : "Unable to save project",
                    ),
                  );
                }}
              >
                Back up project
              </button>
              <button
                type="button"
                className={popoverStyles.item}
                onClick={() => {
                  setBackupError("");
                  importInput.current?.click();
                  close();
                }}
              >
                Restore project
              </button>
            </>
          )}
        </Popover>
      </div>
    </footer>
  );
}
