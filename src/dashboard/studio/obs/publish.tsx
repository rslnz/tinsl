import { Button } from "../../ui/button.js";
import { Help } from "../../ui/help.js";
import { IconBroadcast, IconPower, IconRotateCw, IconSettings } from "../../ui/icons.js";
import { popoverStyles as menu, Popover } from "../../ui/popover.js";
import { Switch } from "../../ui/switch.js";
import { Action } from "../action.js";
import layout from "../studio.module.css";
import styles from "./publish.module.css";
import { RetryStatus } from "./retry-status.js";
import { sceneWarning } from "./scenes.js";
import { SyncSpinner } from "./sync-status.js";
import type { State } from "./use-output.js";

export function ConnectionActions({ state, close }: { state: State; close: () => void }) {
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
      <div className={menu.divider} />
      <Action danger icon={<IconPower />} onClick={disconnect}>
        Disconnect
      </Action>
    </>
  );
}

function ConnectButton({ session }: Pick<State, "session">) {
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

function ObsActions({ state }: { state: State }) {
  const { connected, auto, syncing, changes, session } = state;

  return (
    <>
      {connected && (!auto || (!syncing && changes.length > 0)) && (
        <Button
          variant="primary"
          className={styles.apply}
          disabled={syncing || !changes.length || !session.writable}
          title={changes.length > 1 ? `Apply changes to ${changes.length} scenes` : undefined}
          onClick={() => state.apply(changes)}
        >
          Apply
        </Button>
      )}
      <Popover
        align="right"
        triggerQuiet
        triggerIcon
        triggerLabel="OBS settings"
        triggerTitle="OBS settings"
        trigger={<IconSettings size={16} />}
      >
        {(close) => (
          <div className={styles.menu}>
            <ConnectionActions state={state} close={close} />
          </div>
        )}
      </Popover>
    </>
  );
}

export function SceneWarning({ session, name }: { session: State["session"]; name?: string }) {
  const message = name ? sceneWarning(session.video, name) : undefined;
  if (!message) return null;
  return (
    <Help warning label={`Decoration warning for ${name}`}>
      {message}
    </Help>
  );
}

export function DraftWarning({ session }: { session: State["session"] }) {
  if (!session.alternateDraft) return null;
  return (
    <Help warning label="OBS draft warning">
      This collection uses a separate local draft. The original draft could not be read and was kept
      unchanged.
    </Help>
  );
}

export function ConnectionMenu({ state }: { state: State }) {
  const { syncing, session } = state;

  if (!session.connected)
    return (
      <div className={styles.connection}>
        <ConnectButton session={session} />
      </div>
    );

  return (
    <h2 className={styles.heading}>
      <span className={layout.fold}>
        OBS scenes
        <span className={styles.indicator}>
          {syncing ? <SyncSpinner /> : <i className={styles.dot} />}
        </span>
      </span>
      <DraftWarning session={session} />
      <ObsActions state={state} />
    </h2>
  );
}
