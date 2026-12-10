import { type ChangeEvent, useRef, useState } from "react";
import type { EditorAppState } from "../shared/index.js";
import styles from "./dashboard-page.module.css";
import { downloadProject, restoreProject } from "./state/project-backup.js";
import { ICON_SIZE, IconArchive } from "./ui/icons.js";
import { Notice } from "./ui/notice.js";
import { Popover, popoverStyles } from "./ui/popover.js";

export function BackupMenu({ app }: { app: EditorAppState }) {
  const importInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");

  async function importProject(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || !window.confirm("Replace the current project with this backup?")) return;

    try {
      await restoreProject(file);
      location.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to restore project");
    }
  }

  function backup() {
    setError("");
    void downloadProject(app).catch((cause: unknown) =>
      setError(cause instanceof Error ? cause.message : "Unable to save project"),
    );
  }

  return (
    <div className={styles.backupMenu}>
      <input
        hidden
        ref={importInput}
        type="file"
        accept=".json,application/json"
        onChange={(event) => void importProject(event)}
      />
      <Popover
        trigger={
          <>
            <IconArchive size={ICON_SIZE.sm} />
            <span className={styles.backupLabel}>Backups</span>
          </>
        }
        triggerLabel="Backups"
        triggerQuiet
      >
        {(close) => (
          <>
            <button
              type="button"
              className={popoverStyles.item}
              onClick={() => {
                close();
                backup();
              }}
            >
              Download project backup
            </button>
            <button
              type="button"
              className={popoverStyles.item}
              onClick={() => {
                setError("");
                importInput.current?.click();
                close();
              }}
            >
              Import project backup
            </button>
          </>
        )}
      </Popover>
      {error && (
        <div className={styles.backupError}>
          <Notice tone="error">{error}</Notice>
        </div>
      )}
    </div>
  );
}
