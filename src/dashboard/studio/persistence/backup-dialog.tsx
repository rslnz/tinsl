import { useState } from "react";
import { Button } from "../../ui/button.js";
import { Actions, Modal } from "../../ui/modal.js";
import { Select } from "../../ui/select.js";
import { useScenes } from "../scene-context.js";
import type { Session, Workspace } from "../session.js";
import type { Studio } from "../use-studio.js";
import { type Backup, destinations, restoreBackup, restoreBackupWidgets } from "./backup.js";
import s from "./export.module.css";
import { write } from "./storage.js";

function summaryText(canRestoreObs: boolean, hasObs: boolean, widgetCount: number) {
  const widgets = `${widgetCount} ${widgetCount === 1 ? "widget" : "widgets"}`;
  if (canRestoreObs && widgetCount)
    return `Replace OBS decorations and ${widgets} with this backup?`;
  if (canRestoreObs) return "Replace OBS decorations with this backup?";
  if (widgetCount && hasObs) return `OBS is not connected. Restore ${widgets} from this backup?`;
  if (widgetCount) return `Replace local widgets with ${widgets} from this backup?`;

  return "Connect OBS to restore OBS scenes from this backup.";
}

export function BackupDialog({
  backup,
  studio,
  session,
  workspace,
  close,
}: {
  backup: Backup;
  studio: Studio;
  session: Session;
  workspace: Workspace;
  close: () => void;
}) {
  const { scenes } = useScenes();
  const [keys, setKeys] = useState(() => destinations(backup, scenes));
  const [busy, loading] = useState(false);
  const [error, fail] = useState("");

  const hasObs = backup.project.items.length > 0;
  const canRestoreObs = hasObs && scenes.length > 0;
  const widgetCount = backup.widgets?.length ?? 0;
  const missingTarget =
    canRestoreObs &&
    backup.project.items.some(
      (p) => !p.missingScene && !scenes.some((scene) => scene.key === keys[p.scene]),
    );

  async function restore() {
    loading(true);
    fail("");

    try {
      if (canRestoreObs) {
        const project = await restoreBackup(backup, scenes, keys);
        if (workspace === "obs") {
          studio.cancel();
          studio.update({ project, id: "", scene: studio.scene });
        } else if (session.scope) {
          await write(session.scope, project);
        }
      }

      if (widgetCount > 0) {
        const restored = await restoreBackupWidgets(backup);
        await session.widgets.replaceAll(restored);
        if (workspace === "manual") studio.cancel();
      }

      close();
    } catch {
      fail("Couldn’t restore project.");
      loading(false);
    }
  }

  return (
    <Modal title="Restore backup" close={close} busy={busy} failure={error}>
      <p>{summaryText(canRestoreObs, hasObs, widgetCount)}</p>
      {canRestoreObs &&
        backup.scenes.map(
          (scene, i) =>
            backup.project.items.some((item) => item.scene === i) && (
              <div key={scene.key} className={s.field}>
                <span>{scene.name}</span>
                <Select
                  label={scene.name}
                  className={s.select}
                  value={keys[i] ?? ""}
                  placeholder="Select scene"
                  disabled={busy}
                  options={scenes.map((entry) => ({ value: entry.key, label: entry.name }))}
                  onChange={(next) => {
                    const updated = keys.slice();
                    updated[i] = next;
                    setKeys(updated);
                  }}
                />
              </div>
            ),
        )}
      <Actions cancel={close}>
        <Button
          variant="primary"
          disabled={busy || (!canRestoreObs && !widgetCount) || missingTarget}
          onClick={restore}
        >
          Restore
        </Button>
      </Actions>
    </Modal>
  );
}
