import { IconRedo, IconUndo } from "../ui/icons.js";
import { MenuButton, popoverStyles as menu } from "../ui/popover.js";
import { Action } from "./action.js";
import { ConnectionActions, ObsProjectActions, useObsBackupInput } from "./obs/publish.js";
import type { State } from "./obs/use-output.js";
import type { Studio } from "./use-studio.js";

export function ProjectMenu({
  studio,
  output,
  history,
}: {
  studio: Studio;
  output: State;
  history?: (redo?: boolean) => void;
}) {
  const { pickBackup, backupInput } = useObsBackupInput(output.session, studio);

  return (
    <>
      <MenuButton label="Dock menu">
        {(close) => {
          const run = (action: () => void) => () => {
            close();
            action();
          };

          return (
            <>
              {history && (studio.history.canUndo || studio.history.canRedo) && (
                <>
                  {studio.history.canUndo && (
                    <Action icon={<IconUndo />} onClick={run(() => history())}>
                      Undo
                    </Action>
                  )}
                  {studio.history.canRedo && (
                    <Action icon={<IconRedo />} onClick={run(() => history(true))}>
                      Redo
                    </Action>
                  )}
                  <div className={menu.divider} />
                </>
              )}
              <ObsProjectActions
                state={output}
                studio={studio}
                close={close}
                pickBackup={pickBackup}
                includeCurrentScene
                separateDiscard
              />
              <div className={menu.divider} />
              <ConnectionActions state={output} close={close} />
            </>
          );
        }}
      </MenuButton>

      {backupInput}
    </>
  );
}
