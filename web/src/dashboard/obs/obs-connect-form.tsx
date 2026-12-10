import { useState } from "react";
import { ICON_SIZE, IconAlert } from "../ui/icons.js";
import styles from "./obs-dialog.module.css";
import { isLocalObsAddress, needsSecureDomainHint } from "./obs-network.js";
import { savedPassword } from "./obs-preferences.js";
import type { useObsConnection } from "./use-obs-connection.js";

function NetworkNote({ address }: { address: string }) {
  if (isLocalObsAddress(address)) {
    return (
      <p className={styles.networkNote}>
        For a local OBS address, allow access to your local network or apps on this device when your
        browser asks.
      </p>
    );
  }

  if (needsSecureDomainHint(address)) {
    return (
      <p className={styles.networkNote}>
        Browsers may block ws:// for custom domains. Try a .local name or use wss://.
      </p>
    );
  }

  return null;
}

export function ObsConnectForm({
  obs,
  onConnected,
}: {
  obs: ReturnType<typeof useObsConnection>;
  onConnected: () => void;
}) {
  const [address, setAddress] = useState(obs.address);
  const [password, setPassword] = useState("");
  const [replacePassword, setReplacePassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [stored, setStored] = useState(() => savedPassword(obs.address));

  const useStored = stored !== undefined && !replacePassword && !obs.passwordRejected;
  const busy = obs.status === "connecting" || obs.status === "reconnecting";

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();

        void obs.connect(address, useStored ? stored : password, remember).then((ok) => {
          setPassword("");
          if (ok) onConnected();
        });
      }}
    >
      <p className={styles.setupNote}>
        <IconAlert size={ICON_SIZE.sm} />
        <span>
          Enable WebSocket Server in OBS under <strong>Tools → WebSocket Server Settings</strong>.
        </span>
      </p>
      {obs.status === "reconnecting" && <p role="status">Reconnecting to OBS…</p>}
      <label>
        OBS WebSocket address
        <input
          type="url"
          autoCapitalize="none"
          spellCheck={false}
          disabled={busy}
          value={address}
          onChange={(event) => {
            setAddress(event.target.value);
            setStored(savedPassword(event.target.value));

            setPassword("");
            setReplacePassword(false);
          }}
        />
      </label>
      <NetworkNote address={address} />
      {useStored ? (
        <p>Using the saved OBS password.</p>
      ) : (
        <label>
          Password
          <input
            type="password"
            autoComplete="off"
            disabled={busy}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
      )}
      <label className={styles.remember}>
        <input
          type="checkbox"
          disabled={busy}
          checked={remember}
          onChange={(event) => setRemember(event.target.checked)}
        />
        Remember password in this browser
      </label>
      <button type="submit" disabled={busy || !address.trim()}>
        {obs.status === "connecting" ? "Connecting…" : "Connect"}
      </button>
      <div className={styles.actions}>
        {useStored && (
          <button
            className={styles.secondary}
            type="button"
            disabled={busy}
            onClick={() => setReplacePassword(true)}
          >
            Change password
          </button>
        )}
        {stored !== undefined && (
          <button
            className={styles.secondary}
            type="button"
            onClick={() => {
              obs.forgetPassword(address);
              setStored(undefined);
              setPassword("");
            }}
          >
            Forget password
          </button>
        )}
        {busy && (
          <button className={styles.secondary} type="button" onClick={obs.disconnect}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
