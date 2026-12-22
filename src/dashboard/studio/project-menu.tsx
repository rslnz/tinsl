import { useRef, useState } from "react";
import { UnsupportedDecorations } from "../../shared/decoration-format.js";

import { DockSetup } from "../dock/setup.js";
import {
  IconBroadcast,
  IconDownload,
  IconMore,
  IconRedo,
  IconReset,
  IconUndo,
  IconUpload,
} from "../ui/icons.js";
import { popoverStyles as menu, Popover } from "../ui/popover.js";
import { Action } from "./action.js";
import { discardChanges } from "./obs/drafts.js";
import { ConnectionActions } from "./obs/publish.js";
import type { State } from "./obs/use-output.js";
import { parseBackup } from "./persistence/backup.js";
import { importProject } from "./persistence/import-project.js";
import { exportScene } from "./persistence/quick-export.js";
import type { Workspace } from "./session.js";
import type { Studio } from "./use-studio.js";

export function ProjectMenu({
  studio,
  output,
  workspace,
  history,
}: {
  studio: Studio;
  output: State;
  workspace: Workspace;
  history?: (redo?: boolean) => void;
}) {
  const { session, syncing, changes } = output;
  const input = useRef<HTMLInputElement>(null);
  const [setup, showSetup] = useState(false);

  async function read(file: File) {
    try {
      const backup = parseBackup(JSON.parse(await file.text()));
      if (!backup.project.items.length && !backup.widgets?.length) {
        session.notify("No decorations or widgets in this file.");
        return;
      }

      if (session.dock && !backup.project.items.length) {
        session.notify("Open Studio to import standalone widgets.");
        return;
      }

      if (!session.dock && !backup.project.items.length && backup.widgets?.length === 1) {
        await importProject(
          { file: backup, selected: backup, choices: [], policy: "skip" },
          output,
          studio,
          () => !!input.current?.isConnected,
        );
        session.notify("Widget imported");
        return;
      }

      studio.open({ backup });
    } catch (error) {
      if (error instanceof UnsupportedDecorations) return session.warn(error.message);
      session.warn("Couldn’t import the project. Check the file and browser storage.");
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
        trigger={session.dock ? <IconMore /> : "Project"}
        triggerIcon={session.dock}
        triggerLabel={session.dock ? "Dock menu" : "Project"}
        triggerTitle={session.dock ? "Dock menu" : null}
        triggerQuiet
        triggerChevron={!session.dock}
        align={session.dock ? "right" : "left"}
        focusOptions
      >
        {(close) => {
          const run = (action: () => void) => () => {
            close();
            action();
          };

          return (
            <>
              {history && (studio.canUndo || studio.canRedo) && (
                <>
                  {studio.canUndo && (
                    <Action icon={<IconUndo />} onClick={run(() => history())}>
                      Undo
                    </Action>
                  )}
                  {studio.canRedo && (
                    <Action icon={<IconRedo />} onClick={run(() => history(true))}>
                      Redo
                    </Action>
                  )}
                  <div className={menu.divider} />
                </>
              )}
              <Action
                icon={<IconDownload />}
                disabled={
                  !studio.project.items.length && !session.widgets.list.length && !session.connected
                }
                onClick={run(() => studio.open({ backup: null }))}
              >
                Export project…
              </Action>
              <Action
                icon={<IconUpload />}
                disabled={syncing}
                onClick={run(() => input.current?.click())}
              >
                Import project…
              </Action>
              {!session.dock && (
                <>
                  <div className={menu.divider} />
                  <Action icon={<IconBroadcast />} onClick={run(() => showSetup(true))}>
                    OBS dock…
                  </Action>
                </>
              )}
              {session.dock && studio.items.length > 0 && (
                <Action
                  icon={<IconDownload />}
                  onClick={run(() => exportScene(session, studio.scene))}
                >
                  Export scene JSON
                </Action>
              )}
              {workspace === "obs" && changes.length > 0 && (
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
              {session.dock && (
                <>
                  <div className={menu.divider} />
                  <ConnectionActions state={output} close={close} />
                </>
              )}
            </>
          );
        }}
      </Popover>

      {setup && <DockSetup close={() => showSetup(false)} />}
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
