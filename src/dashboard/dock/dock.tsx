import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  isEmptyShape,
  isItemHidden,
  screen,
  setSceneHidden,
  setSourceHidden,
  sourceKey,
  sourceName,
} from "../../shared/scene/scene.js";
import { useNavigationField } from "../state/navigation.js";
import { EditorScope, Notices, useDeleteKey } from "../studio/editor-controls.js";
import { useCorners } from "../studio/inspector/corner-tools.js";
import { Inspector } from "../studio/inspector/inspector.js";
import { Transfer } from "../studio/inspector/panels.js";
import { sceneLabel, sceneSummaries, sourceSummaries } from "../studio/layer-summary.js";
import { Connect } from "../studio/obs/connect.js";
import { DraftWarning, SceneWarning } from "../studio/obs/publish.js";
import { RetryStatus } from "../studio/obs/retry-status.js";
import { SyncSpinner } from "../studio/obs/sync-status.js";
import { type State, useOutput } from "../studio/obs/use-output.js";
import { BackupDialog } from "../studio/persistence/backup-dialog.js";
import { ProjectMenu } from "../studio/project-menu.js";
import { SceneThumb, SceneTitle, scenePickerStyles } from "../studio/scene-picker-grid.js";
import { type Session, useSession } from "../studio/session.js";
import { shapeEditor } from "../studio/shape-editor.js";
import { availableSources } from "../studio/sidebar/source-tree.js";
import { WidgetTree } from "../studio/sidebar/widget-tree.js";
import layout from "../studio/studio.module.css";
import { useUndo } from "../studio/toolbar.js";
import type { WorkspaceHistory } from "../studio/use-history.js";
import { type Studio, useStudio } from "../studio/use-studio.js";
import { Button } from "../ui/button.js";
import { IconButton } from "../ui/icon-button.js";
import { IconEye, IconEyeOff } from "../ui/icons.js";
import { Modal } from "../ui/modal.js";
import { Select, SelectItem, SelectPopover } from "../ui/select.js";
import selectStyles from "../ui/select.module.css";
import { ProjectStorage, Scenes } from "../workspace.js";
import s from "./dock.module.css";

function ScenePicker({ studio, output }: { studio: Studio; output: State }) {
  const { scenes, program, onAir, ratio } = output.session;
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

  const current = scenes[scene];
  const currentName = current?.name ?? "";
  const currentLabel = output.changes.includes(scene) ? `• ${currentName}` : currentName;
  const triggerText = scene === program && onAir ? `On air · ${currentLabel}` : currentLabel;
  const summaries = sceneSummaries(studio.project, scenes.length);

  function meta(index: number) {
    const base = sceneLabel(summaries[index]);
    if (index !== program) return base;
    return `${base} · ${onAir ? "On air" : "Program"}`;
  }

  return (
    <SelectPopover
      title="Scene"
      label={`Scene: ${currentName}`}
      className={s.scene}
      trigger={<span className={selectStyles.value}>{triggerText}</span>}
    >
      {(close) => (
        <div className={s.sceneList} style={{ "--obs-ratio": ratio } as CSSProperties}>
          {scenes.map(({ name, key }, i) => {
            const hidden = summaries[i]?.hidden;
            const changed = output.changes.includes(i);
            return (
              <SelectItem
                key={key}
                className={s.sceneOption}
                selected={i === scene}
                choose={() => go(i)}
                close={close}
              >
                <SceneThumb
                  index={i}
                  live={i === program}
                  liveTitle={onAir ? "On air" : "Active scene in OBS"}
                />
                <span className={scenePickerStyles.meta} data-hidden={hidden || undefined}>
                  <SceneTitle name={name} changed={changed} hidden={hidden} />
                  <small>{meta(i)}</small>
                </span>
              </SelectItem>
            );
          })}
        </div>
      )}
    </SelectPopover>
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
  const active =
    item?.target ??
    anchor ??
    items.find((entry) => !isItemHidden(entry, studio.project))?.target ??
    screen;

  const key = sourceKey(active);
  const summary = sourceSummaries(items, scene, studio.project);
  const { items: owned, count, hidden: sourceHidden, toggleDisabled } = summary(active);

  function toggleSource() {
    studio.update({
      scene,
      id: item?.id ?? "",
      project: setSourceHidden(studio.project, scene, active, !sourceHidden),
    });
  }

  return (
    <aside className={s.layers} data-view-scroll="sources">
      <div className={s.source}>
        <Select
          label="Source"
          value={key}
          options={sources.map((src) => {
            const srcCount = summary(src).count;
            const name = sourceName(src, scene);
            return {
              value: sourceKey(src),
              shortLabel: name,
              label: srcCount ? `${name} (${srcCount})` : name,
            };
          })}
          onChange={(id) =>
            studio.focus(
              "",
              sources.find((src) => sourceKey(src) === id),
            )
          }
        />
        {(count > 0 || sourceHidden) && (
          <IconButton
            quiet
            disabled={toggleDisabled}
            title={
              toggleDisabled
                ? "Hidden in OBS"
                : sourceHidden
                  ? `Show ${sourceName(active, scene)} decorations`
                  : `Hide ${sourceName(active, scene)} decorations`
            }
            onClick={toggleSource}
          >
            {sourceHidden ? <IconEyeOff size={14} /> : <IconEye size={14} />}
          </IconButton>
        )}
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
  useEffect(() => {
    if (editing && !inspecting) inspect(false);
  }, [editing, inspecting]);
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
  const output = useOutput(studio.scene, studio.project, studio.history.edited, session);
  const corners = useCorners(shapeEditor(studio));

  const { item, style, modal, scene } = studio;
  const close = () => studio.open(null);
  useDeleteKey(studio, corners);
  const undo = useUndo(studio, output);

  const hasSceneItems = studio.items.some((entry) => !isEmptyShape(entry));
  const sceneHidden = Boolean(studio.project.hiddenScenes?.includes(scene));

  function toggleScene() {
    studio.update({
      scene,
      id: item?.id ?? "",
      project: setSceneHidden(studio.project, scene, !sceneHidden),
    });
  }

  return (
    <EditorScope studio={studio}>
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
          {(hasSceneItems || sceneHidden) && (
            <IconButton
              quiet
              title={sceneHidden ? "Show scene decorations" : "Hide scene decorations"}
              onClick={toggleScene}
            >
              {sceneHidden ? <IconEyeOff size={14} /> : <IconEye size={14} />}
            </IconButton>
          )}
          <SceneWarning session={session} name={session.scenes[scene]?.name} />
          <DraftWarning session={session} />
          <ProjectMenu studio={studio} output={output} history={undo} />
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

        <Notices alerts={session.alerts}>{studio.message}</Notices>
        {modal === "transfer" && item && style && (
          <Modal title="Copy to scenes" close={close}>
            <Transfer close={close} item={item} kind={style.kind} done={studio.copy} />
          </Modal>
        )}
        {modal && typeof modal === "object" && (
          <BackupDialog
            output={output}
            backup={modal.backup}
            studio={studio}
            session={session}
            close={close}
          />
        )}
      </main>
    </EditorScope>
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
    <ProjectStorage sheet={true}>
      <Dock />
    </ProjectStorage>
  );
}
