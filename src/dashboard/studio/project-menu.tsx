import { useRef, useState } from "react";
import { isSceneProject } from "../../shared/scene/validation.js";
import { IconDownload, IconReset, IconUpload } from "../ui/icons.js";
import { popoverStyles as menu, Popover } from "../ui/popover.js";
import { Action } from "./action.js";
import { discardChanges } from "./obs/drafts.js";
import type { State } from "./obs/use-output.js";
import { downloadBackup, parseBackup } from "./persistence/backup.js";
import { empty, read as readStored } from "./persistence/storage.js";
import type { Workspace } from "./session.js";
import type { Studio } from "./use-studio.js";

export function ProjectMenu({
  studio,
  output,
  workspace,
}: {
  studio: Studio;
  output: State;
  workspace: Workspace;
}) {
  const { session, syncing, auto, changes } = output;
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const savedObs =
    workspace === "obs" ? studio.project : session.scope ? readStored(session.scope) : null;
  const obsProject = isSceneProject(savedObs) ? savedObs : empty;
  const hasBackupContent = obsProject.items.length > 0 || session.widgets.list.length > 0;

  async function download() {
    setBusy(true);

    try {
      await downloadBackup(obsProject, session.scenes, session.widgets.list);
    } catch {
      session.notify("Couldn’t download backup.");
    } finally {
      setBusy(false);
    }
  }

  async function read(file: File) {
    try {
      studio.open({ backup: parseBackup(JSON.parse(await file.text())) });
    } catch {
      session.notify("Invalid project backup.");
    }
  }

  function discard() {
    const project = discardChanges(studio.project, output.outputs, changes);
    const id = project.items.some((item) => item.id === studio.id) ? studio.id : "";

    studio.cancel();
    studio.update({ project, id, scene: studio.scene });
  }

  return (
    <>
      <Popover
        trigger="Project"
        triggerLabel="Project"
        triggerTitle={null}
        triggerQuiet
        triggerChevron
        align="left"
        focusOptions
      >
        {(close) => {
          const run = (action: () => void) => () => {
            close();
            action();
          };

          return (
            <>
              <Action
                icon={<IconDownload />}
                disabled={busy || !hasBackupContent}
                onClick={run(download)}
              >
                Download backup
              </Action>
              <Action
                icon={<IconUpload />}
                disabled={syncing || busy}
                onClick={run(() => input.current?.click())}
              >
                Restore backup…
              </Action>
              {workspace === "obs" && !auto && changes.length > 0 && (
                <>
                  <div className={menu.divider} />
                  <Action
                    icon={<IconReset />}
                    disabled={syncing || !output.connected}
                    onClick={run(discard)}
                  >
                    Discard changes
                  </Action>
                </>
              )}
            </>
          );
        }}
      </Popover>

      <input
        hidden
        ref={input}
        type="file"
        accept=".json"
        onChange={({ currentTarget }) => {
          const file = currentTarget.files?.[0];
          currentTarget.value = "";
          if (file) void read(file);
        }}
      />
    </>
  );
}
