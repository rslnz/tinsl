import { type CSSProperties, useEffect, useMemo, useState } from "react";
import { screen, sourceName } from "../../../shared/scene/scene.js";
import { Button } from "../../ui/button.js";
import { Actions, Modal } from "../../ui/modal.js";
import { Select } from "../../ui/select.js";
import type { State } from "../obs/use-output.js";
import s from "../persistence/export.module.css";
import { SceneContext } from "../scene-context.js";
import { ScenePickerGrid } from "../scene-picker-grid.js";
import type { Session, Workspace } from "../session.js";
import type { Studio } from "../use-studio.js";
import { appendCanvas } from "../widget-copy.js";

export function useCommitTransfer(
  workspace: Workspace,
  session: Session,
  studio: Studio,
  output: State,
) {
  const transfer = session.transfer;
  const commit = transfer?.commit;

  useEffect(() => {
    if (workspace !== "obs" || !transfer || !commit || !output.connected) return;
    if (!session.writable) {
      session.dismissTransfer();
      session.notify("Couldn’t copy decorations.");
      return;
    }

    const index = session.scenes.findIndex((scene) => scene.key === commit.sceneKey);
    const destination = session.scenes[index];
    const source = [screen, ...(destination?.sources ?? [])].find(
      (entry) => entry.id === commit.sourceId,
    );

    if (!destination || !source) {
      session.dismissTransfer();
      session.notify("Couldn’t copy decorations.");
      return;
    }

    try {
      studio.cancel();
      studio.update(
        appendCanvas(
          transfer.project,
          studio.project,
          index,
          destination.sources,
          source,
          studio.canvasSize,
        ),
      );
      session.dismissTransfer();
    } catch {
      session.dismissTransfer();
      session.notify("Couldn’t copy decorations.");
    }
  }, [workspace, transfer, commit, output.connected, session, studio]);
}

interface Props {
  name: string;
  session: Session;
}

export function CanvasTransfer({ name, session }: Props) {
  const scenes = session.obsScenes;
  const [key, select] = useState(() => scenes[session.program]?.key ?? scenes[0]?.key ?? "");
  const [target, pick] = useState(screen.id);
  const index = scenes.findIndex((scene) => scene.key === key);
  const destination = scenes[index];
  const targets = [screen, ...(destination?.sources ?? [])];
  const source = targets.find((entry) => entry.id === target);

  const obsSceneContext = useMemo(
    () => ({ scenes, program: session.program, scope: session.scope }),
    [scenes, session.program, session.scope],
  );

  function cancel() {
    session.dismissTransfer();
  }

  function transfer() {
    if (!destination || !source) return;
    session.commitTransfer(destination.key, source.id);
  }

  const targetOptions = targets.map((entry) => ({
    value: entry.id,
    label: sourceName(entry, index),
  }));

  return (
    <Modal title={`Copy ${name} to scene`} close={cancel}>
      <SceneContext.Provider value={obsSceneContext}>
        <div className={s.fields} style={{ "--obs-ratio": session.ratio } as CSSProperties}>
          <ScenePickerGrid
            scenes={scenes}
            value={key}
            label="Scene"
            subtitle={(entry) =>
              entry.sources.length === 1 ? "1 source" : `${entry.sources.length} sources`
            }
            onChange={(next) => {
              select(next);
              pick(screen.id);
            }}
          />

          <div className={s.field}>
            <span>Source</span>
            <Select
              label="Source"
              className={s.select}
              value={target}
              options={targetOptions}
              onChange={pick}
            />
          </div>
        </div>
      </SceneContext.Provider>

      {!session.connected && <p className={s.hint}>Waiting for OBS…</p>}
      {session.connected && !session.writable && (
        <p className={s.hint}>OBS is open in another tab. Take control there to copy.</p>
      )}

      <Actions cancel={cancel}>
        <Button
          variant="primary"
          disabled={!session.connected || !session.writable || !destination || !source}
          onClick={transfer}
        >
          Copy to scene
        </Button>
      </Actions>
    </Modal>
  );
}
