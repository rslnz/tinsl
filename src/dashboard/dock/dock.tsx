import { useLayoutEffect, useRef, useState } from "react";
import { screen, sourceKey, sourceName } from "../../shared/scene/scene.js";
import { NavigationContext, useNavigationField } from "../state/navigation.js";
import { Notices, useDeleteKey } from "../studio/editor-controls.js";
import { useCorners } from "../studio/inspector/corner-tools.js";
import { Inspector } from "../studio/inspector/inspector.js";
import { Transfer } from "../studio/inspector/panels.js";
import { Connect } from "../studio/obs/connect.js";
import { DraftWarning, SceneWarning } from "../studio/obs/publish.js";
import { RetryStatus } from "../studio/obs/retry-status.js";
import { SyncSpinner } from "../studio/obs/sync-status.js";
import { type State, useOutput } from "../studio/obs/use-output.js";
import { BackupDialog } from "../studio/persistence/backup-dialog.js";
import { ProjectMenu } from "../studio/project-menu.js";
import { type Session, useSession } from "../studio/session.js";
import { availableSources } from "../studio/sidebar/source-tree.js";
import { WidgetTree } from "../studio/sidebar/widget-tree.js";
import layout from "../studio/studio.module.css";
import { useUndo } from "../studio/toolbar.js";
import type { WorkspaceHistory } from "../studio/use-history.js";
import { type Studio, useStudio } from "../studio/use-studio.js";
import { Button } from "../ui/button.js";
import { Modal } from "../ui/modal.js";
import { Select } from "../ui/select.js";
import { Switch } from "../ui/switch.js";
import { SheetContext } from "../ui/use-sheet.js";
import { ProjectStorage, Scenes } from "../workspace.js";
import s from "./dock.module.css";

function ScenePicker({ studio, output }: { studio: Studio; output: State }) {
  const { scenes, program, onAir } = output.session;
  const { scene, go } = studio;
  const programKey = scenes[program]?.key;
  const previous = useRef(studio.navigation.initial?.get("program"));
  useNavigationField("program", programKey);

  // Follow program until the user switches to another scene for editing.
  useLayoutEffect(() => {
    const last = previous.current;
    previous.current = programKey;
    if (last === programKey || scene === program) return;
    if (!last || scenes[scene]?.key === last) go(program);
  }, [programKey, program, scene, scenes, go]);

  return (
    <Select
      className={s.scene}
      label="Scene"
      value={scenes[scene]?.key ?? ""}
      options={scenes.map(({ name, key }, i) => {
        const label = output.changes.includes(i) ? `• ${name}` : name;
        if (program !== i) return { value: key, label };

        return {
          value: key,
          label: `${label} · ${onAir ? "On air" : "Program"}`,
          shortLabel: onAir ? `On air · ${label}` : label,
        };
      })}
      onChange={(key) => go(scenes.findIndex((entry) => entry.key === key))}
    />
  );
}

function Layers({
  studio,
  session,
  inspect,
}: {
  studio: Studio;
  session: Session;
  inspect: () => void;
}) {
  const { items, item, anchor, scene } = studio;
  const sources = availableSources(session.scenes[scene]?.sources ?? [], items);
  const active = item?.target ?? anchor ?? items.find((entry) => !entry.hidden)?.target ?? screen;
  const key = sourceKey(active);
  const owned = items.filter((entry) => sourceKey(entry.target) === key);

  return (
    <aside className={s.layers} data-view-scroll="sources">
      <div className={s.source}>
        <Select
          label="Source"
          value={key}
          options={sources.map((src) => {
            const count = items.filter((p) => sourceKey(p.target) === sourceKey(src)).length;
            const name = sourceName(src, scene);
            return {
              value: sourceKey(src),
              shortLabel: name,
              label: count ? `${name} (${count})` : name,
            };
          })}
          onChange={(id) =>
            studio.focus(
              "",
              sources.find((src) => sourceKey(src) === id),
            )
          }
        />
        <label htmlFor="contain">
          Keep inside
          <Switch
            id="contain"
            label="Keep decorations inside source bounds"
            checked={studio.containFor(active)}
            onChange={(next) => studio.setSourceContain(active, next)}
          />
        </label>
      </div>
      <WidgetTree
        key={key}
        studio={studio}
        session={session}
        inspect={inspect}
        target={active}
        items={owned}
      />
    </aside>
  );
}

function DockPanel({
  studio,
  session,
  corners,
}: {
  studio: Studio;
  session: Session;
  corners: ReturnType<typeof useCorners>;
}) {
  const [editing, inspect] = useState(false);
  const inspecting = editing && !!studio.item && !!studio.style;
  if (editing && !inspecting) inspect(false);
  useNavigationField("sidebar", inspecting ? "inspector" : "layers", (saved) => {
    inspect(saved === "inspector" && !!studio.style);
  });

  if (inspecting && studio.item)
    return (
      <Inspector
        key={studio.item.id}
        studio={studio}
        corners={corners}
        onBack={() => inspect(false)}
      />
    );

  return <Layers studio={studio} session={session} inspect={() => inspect(true)} />;
}

function PendingChanges({ output }: { output: State }) {
  const { session, changes, syncing, auto, scene, apply } = output;
  const first = changes[0];
  if (first === undefined || (auto && syncing)) return null;

  const label =
    changes.length > 1
      ? `Apply to ${changes.length} scenes`
      : first === scene
        ? "Apply changes"
        : `Apply to ${session.scenes[first]?.name}`;

  return (
    <footer className={s.pending}>
      <Button
        variant="primary"
        disabled={!session.writable || syncing}
        onClick={() => apply(changes)}
      >
        <span title={label}>{label}</span>
      </Button>
    </footer>
  );
}

function DockEditor({ session, history }: { session: Session; history: WorkspaceHistory }) {
  const studio = useStudio(session, history);
  const output = useOutput(studio.scene, studio.project, studio.edited, session);
  const corners = useCorners(studio);

  const { item, style, modal, scene } = studio;
  const close = () => studio.open(null);
  useDeleteKey(studio, corners);
  const undo = useUndo(studio, output);

  return (
    <NavigationContext.Provider value={studio.navigation}>
      <main className={`${layout.shell} ${s.dock}`}>
        <header className={s.bar}>
          {output.syncing ? (
            <SyncSpinner />
          ) : (
            <i
              className={s.connected}
              data-active={session.writable}
              title={
                session.writable
                  ? "Connected to OBS"
                  : "Another editor is active. Click to take control."
              }
            />
          )}
          <ScenePicker studio={studio} output={output} />
          <SceneWarning session={session} name={session.scenes[scene]?.name} />
          <DraftWarning session={session} />
          <ProjectMenu studio={studio} output={output} workspace="obs" history={undo} />
        </header>
        {output.issue && (
          <div role="alert" className={s.warning}>
            Changes not saved locally
          </div>
        )}

        <DockPanel
          key={session.scenes[scene]?.key}
          studio={studio}
          session={session}
          corners={corners}
        />

        <PendingChanges output={output} />

        <Notices session={session}>{studio.message}</Notices>
        {modal === "transfer" && item && style && (
          <Modal title="Copy to scenes" close={close}>
            <Transfer close={close} item={item} done={studio.copy} />
          </Modal>
        )}
        {modal && typeof modal === "object" && (
          <BackupDialog
            output={output}
            backup={modal.backup}
            studio={studio}
            session={session}
            workspace="obs"
            close={close}
          />
        )}
      </main>
    </NavigationContext.Provider>
  );
}

function Dock() {
  const session = useSession(true);
  if (!session.connected || session.screen !== "obs" || !session.history) {
    return (
      <main className={s.login}>
        {session.waiting ? <RetryStatus session={session} /> : <Connect session={session} />}
      </main>
    );
  }

  return (
    <Scenes session={session}>
      <DockEditor key={session.version} session={session} history={session.history} />
    </Scenes>
  );
}

export function DockPage() {
  return (
    <ProjectStorage>
      <SheetContext.Provider value={true}>
        <Dock />
      </SheetContext.Provider>
    </ProjectStorage>
  );
}
