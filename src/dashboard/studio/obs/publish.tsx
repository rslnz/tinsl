import { type ReactNode, useEffect, useRef } from "react";
import { Button } from "../../ui/button.js";
import { Help } from "../../ui/help.js";
import {
  IconBroadcast,
  IconCheck,
  IconDownload,
  IconPower,
  IconReset,
  IconRotateCw,
  IconSettings,
  IconUpload,
} from "../../ui/icons.js";
import { MenuButton, popoverStyles as menu } from "../../ui/popover.js";
import { Switch } from "../../ui/switch.js";
import { Action } from "../action.js";
import { readObsBackupFile } from "../persistence/import-project.js";
import { hasSceneContent, obsProject } from "../persistence/project-transfer.js";
import { exportAllScenes, exportScene } from "../persistence/quick-export.js";
import layout from "../studio.module.css";
import type { Studio } from "../use-studio.js";
import { discardChanges } from "./drafts.js";
import styles from "./publish.module.css";
import { RetryStatus } from "./retry-status.js";
import type { Catalog } from "./scenes.js";
import { SyncSpinner } from "./sync-status.js";
import type { State } from "./use-output.js";

export function ConnectionActions({
  state,
  close,
  extra,
}: {
  state: State;
  close: () => void;
  extra?: ReactNode;
}) {
  const { session, auto, changes, enable } = state;

  function disconnect() {
    close();
    if (!session.stop()) return;

    if (!session.dock) session.notify("Disconnected · Output unchanged");
  }

  return (
    <>
      {state.connected && (
        <>
          <label
            className={styles.toggle}
            htmlFor="auto-apply"
            title={!auto && changes.length ? "Also applies pending changes" : undefined}
          >
            Auto-apply changes
            <Switch
              id="auto-apply"
              label="Auto-apply changes"
              checked={auto}
              onChange={enable}
              disabled={!session.writable}
            />
          </label>
          <div className={menu.divider} />
        </>
      )}
      <Action
        icon={<IconRotateCw />}
        onClick={() => {
          close();
          session.refresh();
        }}
      >
        Refresh scenes
      </Action>
      {extra}
      <div className={menu.divider} />
      <Action danger icon={<IconPower />} onClick={disconnect}>
        Disconnect
      </Action>
    </>
  );
}

export function ConnectButton({ session }: Pick<State, "session">) {
  if (session.status === "retry") return <RetryStatus session={session} />;

  if (session.status === "failed")
    return (
      <Button onClick={session.start} title="Reconnect to OBS">
        <i className={styles.lost} /> Connection lost
      </Button>
    );

  return (
    <Button variant="primary" className={styles.connect} onClick={session.start}>
      <IconBroadcast /> Connect OBS
    </Button>
  );
}

export function useObsBackupInput(session: State["session"], studio?: Studio) {
  const inputRef = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  return {
    pickBackup: () => inputRef.current?.click(),
    backupInput: studio ? (
      <input
        hidden
        ref={inputRef}
        type="file"
        accept=".json"
        onChange={({ currentTarget }) => {
          const file = currentTarget.files?.[0];
          currentTarget.value = "";
          if (file) void readObsBackupFile(file, session, studio, () => mounted.current);
        }}
      />
    ) : null,
  };
}

export function ObsProjectActions({
  state,
  studio,
  close,
  pickBackup,
  includeCurrentScene = false,
  separateDiscard = false,
}: {
  state: State;
  studio: Studio;
  close: () => void;
  pickBackup: () => void;
  includeCurrentScene?: boolean;
  separateDiscard?: boolean;
}) {
  const { session, syncing, changes, outputs } = state;
  const project = obsProject(session, studio.project);
  const hasItems = session.connected && hasSceneContent(project);
  const hasCurrentSceneItems = studio.items.length > 0;

  function run(action: () => void) {
    return () => {
      close();
      action();
    };
  }

  function discard() {
    if (session.screen !== "obs") return;
    const next = discardChanges(studio.project, outputs, changes);
    const id = next.items.some((item) => item.id === studio.id) ? studio.id : "";

    studio.cancel();
    studio.update({ project: next, id, scene: studio.scene });
  }

  return (
    <>
      <Action
        icon={<IconDownload />}
        disabled={!hasItems}
        onClick={run(() => exportAllScenes(session, project))}
      >
        {includeCurrentScene ? "Export all scenes" : "Export scenes"}
      </Action>
      {includeCurrentScene && hasCurrentSceneItems && (
        <Action
          icon={<IconDownload />}
          onClick={run(() => exportScene(session, studio.scene, studio.project))}
        >
          Export current scene
        </Action>
      )}
      <Action
        icon={<IconUpload />}
        disabled={syncing || !session.writable}
        onClick={run(pickBackup)}
      >
        Import scenes…
      </Action>
      {changes.length > 0 && (
        <>
          {separateDiscard && <div className={menu.divider} />}
          <Action
            icon={<IconReset />}
            disabled={syncing || !state.connected || !session.writable}
            onClick={run(discard)}
          >
            Discard changes
          </Action>
        </>
      )}
    </>
  );
}

function ObsSettings({ state, studio }: { state: State; studio?: Studio }) {
  const { pickBackup, backupInput } = useObsBackupInput(state.session, studio);

  return (
    <>
      <MenuButton label="OBS settings" icon={<IconSettings size={16} />} focusOptions={false}>
        {(close) => (
          <div className={styles.menu}>
            <ConnectionActions
              state={state}
              close={close}
              extra={
                studio && (
                  <>
                    <div className={menu.divider} />
                    <ObsProjectActions
                      state={state}
                      studio={studio}
                      close={close}
                      pickBackup={pickBackup}
                    />
                  </>
                )
              }
            />
          </div>
        )}
      </MenuButton>
      {backupInput}
    </>
  );
}

function sceneWarning(catalog: Catalog | undefined, name: string) {
  if (!catalog?.incompatible?.size) return;
  const issues: string[] = [];
  for (const input of catalog.outputItems.get(name)?.keys() ?? []) {
    const problem = catalog.incompatible.get(input);
    if (problem) issues.push(`OBS source “${input}” is protected. ${problem}`);
  }

  return issues.length ? issues.join(" ") : undefined;
}

export function SceneWarning({
  session,
  name,
}: {
  session: Pick<State["session"], "video">;
  name?: string;
}) {
  const message = name ? sceneWarning(session.video, name) : undefined;
  if (!message) return null;
  return (
    <Help warning label={`Decoration warning for ${name}`}>
      {message}
    </Help>
  );
}

export function DraftWarning({ session }: { session: Pick<State["session"], "alternateDraft"> }) {
  if (!session.alternateDraft) return null;
  return (
    <Help warning label="OBS draft warning">
      This collection uses a separate local draft. The original draft could not be read and was kept
      unchanged.
    </Help>
  );
}

export function ConnectionMenu({ state, studio }: { state: State; studio?: Studio }) {
  const { connected, auto, syncing, changes, session } = state;

  if (!session.connected)
    return (
      <div className={styles.connection}>
        <ConnectButton session={session} />
      </div>
    );

  const showApply = connected && changes.length > 0 && (!auto || !syncing);
  const applyLabel =
    changes.length > 1 ? `Apply changes to ${changes.length} scenes` : "Apply changes";

  return (
    <h2 className={styles.heading}>
      <span className={layout.fold}>
        OBS scenes
        <span className={styles.indicator}>
          {syncing ? <SyncSpinner /> : <i className={styles.dot} />}
        </span>
      </span>
      <DraftWarning session={session} />
      {showApply && (
        <Button
          variant="selected"
          size="xs"
          iconOnly
          disabled={syncing || !session.writable}
          aria-label={applyLabel}
          title={applyLabel}
          onClick={() => state.apply(changes)}
        >
          <IconCheck size={14} />
        </Button>
      )}
      <ObsSettings state={state} studio={studio} />
    </h2>
  );
}
