import { useState } from "react";
import { ICON_SIZE, IconAlert } from "../ui/icons.js";
import { Modal } from "../ui/modal.js";
import styles from "./obs-dialog.module.css";
import { isLocalObsAddress, needsSecureDomainHint } from "./obs-network.js";

interface ObsDialogProps {
  connected: boolean;
  sourceLinked: boolean;
  scenes: string[];
  duplicates: string[];
  error: string;
  onConnect: (address: string, password: string) => Promise<void>;
  onAttach: (scene: string, preferred?: string) => Promise<boolean>;
  onClose: () => void;
}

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

export function ObsDialog({
  connected,
  sourceLinked,
  scenes,
  duplicates,
  error,
  onConnect,
  onAttach,
  onClose,
}: ObsDialogProps) {
  const [address, setAddress] = useState("ws://127.0.0.1:4455");
  const [password, setPassword] = useState("");
  const [scene, setScene] = useState("");
  const [preferred, setPreferred] = useState("");
  const [busy, setBusy] = useState(false);

  async function connect() {
    setBusy(true);
    await onConnect(address, password);
    setPassword("");
    setBusy(false);
  }

  async function attach() {
    setBusy(true);
    const selected = scene || scenes[0];
    if (selected) {
      const attached = await onAttach(
        selected,
        duplicates.includes(preferred) ? preferred : undefined,
      );
      if (attached) onClose();
    }
    setBusy(false);
  }

  return (
    <Modal title="Connect OBS" onClose={onClose}>
      <div className={styles.form}>
        {!connected ? (
          <>
            <p className={styles.setupNote}>
              <IconAlert size={ICON_SIZE.sm} />
              <span>
                Enable WebSocket Server in OBS under{" "}
                <strong>Tools → WebSocket Server Settings</strong>.
              </span>
            </p>
            <label>
              OBS WebSocket address
              <input
                type="url"
                autoCapitalize="none"
                spellCheck={false}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </label>
            <NetworkNote address={address} />
            <label>
              Password
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <button type="button" disabled={busy || !address.trim()} onClick={() => void connect()}>
              Connect
            </button>
          </>
        ) : (
          <>
            <p role="status">
              {sourceLinked
                ? "Widget source found in OBS. Choose a scene to add it."
                : "OBS connected. Choose a scene for this widget."}
            </p>
            <label>
              Scene
              <select value={scene || scenes[0] || ""} onChange={(e) => setScene(e.target.value)}>
                {scenes.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {duplicates.length ? (
              <label>
                Source (all copies using this widget will update)
                <select
                  value={duplicates.includes(preferred) ? preferred : ""}
                  onChange={(e) => setPreferred(e.target.value)}
                >
                  <option value="">Choose a source</option>
                  {duplicates.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <button
              type="button"
              disabled={
                busy ||
                scenes.length === 0 ||
                (duplicates.length > 0 && !duplicates.includes(preferred))
              }
              onClick={() => void attach()}
            >
              {busy ? "Connecting widget…" : "Connect widget"}
            </button>
          </>
        )}
        {error ? (
          <p className={styles.errorNote} role="alert">
            <IconAlert size={ICON_SIZE.sm} />
            <span>{error}</span>
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
