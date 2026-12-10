import { useState } from "react";
import { ICON_SIZE, IconAlert } from "../ui/icons.js";
import { Modal } from "../ui/modal.js";
import { ObsConnectForm } from "./obs-connect-form.js";
import styles from "./obs-dialog.module.css";
import type { useObsWidget } from "./use-obs-widget.js";

type Obs = ReturnType<typeof useObsWidget>;

function sourceStatus(obs: Obs): string {
  if (obs.sourceLinked) return "Widget source found in OBS. Choose a scene to add it.";
  if (obs.legacyMissing)
    return "Previous source not found. Check the OBS address and scene collection, or create a new source.";
  if (obs.sourceMissing)
    return "Source not found in this scene collection. Switch collections in OBS or create a source.";
  return "OBS connected. Choose a scene for this widget.";
}

function SourceForm({ obs, onClose }: { obs: Obs; onClose: () => void }) {
  const [scene, setScene] = useState("");
  const [preferred, setPreferred] = useState("");
  const [oldSource, setOldSource] = useState("");
  const [busy, setBusy] = useState(false);

  const selected = obs.scenes.includes(scene) ? scene : (obs.scenes[0] ?? "");
  const recovery = obs.recovery.includes(oldSource) ? oldSource : "";

  async function attach() {
    setBusy(true);

    try {
      if (await obs.attach(selected, obs.duplicates.includes(preferred) ? preferred : undefined))
        onClose();
    } finally {
      setBusy(false);
    }
  }

  async function rebind() {
    setBusy(true);

    try {
      await obs.rebind(recovery);
    } finally {
      setBusy(false);
    }
  }

  const canAttach = selected && (!obs.duplicates.length || obs.duplicates.includes(preferred));

  return (
    <>
      <p role="status">{sourceStatus(obs)}</p>
      <label>
        Scene
        <select
          disabled={busy || !selected}
          value={selected}
          onChange={(e) => setScene(e.target.value)}
        >
          {obs.scenes.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      {obs.duplicates.length > 0 && (
        <label>
          Source (all copies using this URL will update)
          <select
            disabled={busy}
            value={obs.duplicates.includes(preferred) ? preferred : ""}
            onChange={(e) => setPreferred(e.target.value)}
          >
            <option value="">Choose a source</option>
            {obs.duplicates.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
      )}
      <button type="button" disabled={busy || !canAttach} onClick={() => void attach()}>
        Connect widget
      </button>
      {!obs.sourceLinked && obs.recovery.length > 0 && (
        <>
          <label>
            Replace a previous tinsl source
            <select disabled={busy} value={recovery} onChange={(e) => setOldSource(e.target.value)}>
              <option value="">Choose a source</option>
              {obs.recovery.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <p>This replaces the selected source’s URL and content with the current widget.</p>
          <button
            className={styles.secondary}
            type="button"
            disabled={busy || !recovery}
            onClick={() => void rebind()}
          >
            Replace selected source
          </button>
        </>
      )}
      {(obs.sourceLinked || obs.canUnlink) && (
        <div className={styles.actions}>
          {obs.sourceLinked && (
            <button className={styles.secondary} type="button" disabled={busy} onClick={obs.resend}>
              Resend widget
            </button>
          )}
          {obs.canUnlink && (
            <button className={styles.secondary} type="button" disabled={busy} onClick={obs.unlink}>
              Unlink widget
            </button>
          )}
        </div>
      )}
    </>
  );
}

export function ObsDialog({ obs, onClose }: { obs: Obs; onClose: () => void }) {
  const [editConnection, setEditConnection] = useState(false);

  return (
    <Modal title="Connect OBS" onClose={onClose}>
      <div className={styles.form}>
        {obs.status === "connected" && !editConnection ? (
          <>
            <SourceForm obs={obs} onClose={onClose} />
            <div className={styles.actions}>
              <button
                className={styles.secondary}
                type="button"
                onClick={() => setEditConnection(true)}
              >
                Connection settings
              </button>
              <button className={styles.secondary} type="button" onClick={obs.disconnect}>
                Disconnect
              </button>
            </div>
          </>
        ) : (
          <ObsConnectForm obs={obs} onConnected={() => setEditConnection(false)} />
        )}
        {obs.delivery === "Sent to OBS" && <p role="status">{obs.delivery}</p>}
        {(obs.dialogError || (obs.delivery !== "Sent to OBS" && obs.delivery)) && (
          <p className={styles.errorNote} role="alert">
            <IconAlert size={ICON_SIZE.sm} />
            <span>{obs.dialogError || obs.delivery}</span>
          </p>
        )}
      </div>
    </Modal>
  );
}
