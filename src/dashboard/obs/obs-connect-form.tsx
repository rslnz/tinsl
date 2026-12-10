import { useId, useState } from "react";
import { Button } from "../ui/button.js";
import formStyles from "../ui/form.module.css";
import { Switch } from "../ui/switch.js";
import styles from "./obs-dialog.module.css";
import { isLocalObsAddress, needsSecureDomainHint } from "./obs-network.js";
import { savedPassword } from "./obs-preferences.js";
import type { useObsConnection } from "./use-obs-connection.js";

function AddressField({
  address,
  busy,
  activeAddress,
  onAddress,
}: Pick<ConnectionOptionsProps, "address" | "busy" | "onAddress"> & { activeAddress?: string }) {
  const id = useId();

  return (
    <div className={formStyles.form}>
      <div className={formStyles.label}>
        <div className={styles.addressLabel}>
          <label htmlFor={id}>OBS WebSocket address</label>
          {address.trim() === activeAddress && (
            <span className={styles.connectionStatus} role="status">
              Connected
            </span>
          )}
        </div>
        <input
          id={id}
          type="url"
          name="address"
          autoComplete="off"
          className={formStyles.field}
          autoCapitalize="none"
          spellCheck={false}
          disabled={busy}
          value={address}
          onChange={(event) => onAddress(event.target.value)}
        />
      </div>
      {needsSecureDomainHint(address) && (
        <p className={styles.hint}>
          Try a .local address or wss:// if your browser blocks this address.
        </p>
      )}
    </div>
  );
}

interface ConnectionOptionsProps {
  address: string;
  remember: boolean;
  showRemember: boolean;
  busy: boolean;
  expanded: boolean;
  canForget: boolean;
  onAddress: (address: string) => void;
  onRemember: (remember: boolean) => void;
  onForget: () => void;
}

function ConnectionOptions({
  address,
  remember,
  showRemember,
  busy,
  expanded,
  canForget,
  onAddress,
  onRemember,
  onForget,
}: ConnectionOptionsProps) {
  const rememberId = useId();
  if (expanded && !showRemember && !canForget) return null;

  const fields = (
    <div className={formStyles.form}>
      {!expanded && <AddressField address={address} busy={busy} onAddress={onAddress} />}
      {showRemember && (
        <label className={styles.credentialRow} htmlFor={rememberId}>
          Remember password
          <Switch
            id={rememberId}
            checked={remember}
            label="Remember password"
            disabled={busy}
            onChange={onRemember}
          />
        </label>
      )}
      {canForget && (
        <Button quiet disabled={busy} onClick={onForget}>
          Forget password
        </Button>
      )}
    </div>
  );
  if (expanded) return fields;

  return (
    <details className={styles.disclosure}>
      <summary>Advanced</summary>
      {fields}
    </details>
  );
}

export function ObsConnectForm({
  obs,
  manageCredentials = false,
  onDone,
}: {
  obs: ReturnType<typeof useObsConnection>;
  manageCredentials?: boolean;
  onDone?: () => void;
}) {
  const [address, setAddress] = useState(obs.address);
  const [password, setPassword] = useState("");
  const [editingPassword, setEditingPassword] = useState(false);
  const [editing] = useState(() => manageCredentials && obs.status === "connected");
  const [remember, setRemember] = useState(
    () => !editing || savedPassword(obs.address) !== undefined,
  );
  const [stored, setStored] = useState(() => savedPassword(obs.address));
  const saved = obs.passwordRejected ? undefined : stored;
  const busy = obs.status === "connecting" || obs.status === "reconnecting";

  const addressChanged = address.trim() !== obs.address;
  const changed = addressChanged || Boolean(password) || remember !== (stored !== undefined);
  const needsPassword = saved === undefined && (!editing || addressChanged || obs.passwordRejected);
  const showPassword = editingPassword || needsPassword;
  const connectLabel = editing ? "Apply" : "Connect";

  function changeAddress(value: string) {
    setAddress(value);
    setStored(savedPassword(value));
    setPassword("");
  }

  function forgetPassword() {
    obs.forgetPassword(address);
    setStored(undefined);
  }

  return (
    <form
      className={formStyles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void obs
          .connect(address, password || saved || "", showPassword ? remember : saved !== undefined)
          .then((ok) => {
            setPassword("");
            if (ok) onDone?.();
          });
      }}
    >
      {editing && (
        <AddressField
          address={address}
          busy={busy}
          activeAddress={obs.session?.address}
          onAddress={changeAddress}
        />
      )}
      <PasswordField
        show={showPassword}
        editing={editing}
        saved={saved !== undefined}
        busy={busy}
        value={password}
        onChange={setPassword}
        onEdit={() => setEditingPassword(true)}
      />
      {obs.status === "failed" && <ConnectionHelp address={address} />}
      <ConnectionOptions
        address={address}
        remember={remember}
        showRemember={showPassword}
        busy={busy}
        expanded={editing}
        canForget={manageCredentials && !editing && stored !== undefined}
        onAddress={changeAddress}
        onRemember={setRemember}
        onForget={forgetPassword}
      />
      <div className={`${formStyles.actions} ${formStyles.endActions}`}>
        {busy && <Button onClick={obs.disconnect}>Cancel</Button>}
        {obs.status === "connected" && (
          <Button
            variant="danger"
            onClick={() => {
              obs.disconnect();
              onDone?.();
            }}
          >
            Disconnect
          </Button>
        )}
        <Button
          variant="primary"
          type="submit"
          disabled={busy || !address.trim() || (editing && !changed && obs.status === "connected")}
        >
          {busy ? "Connecting…" : connectLabel}
        </Button>
      </div>
    </form>
  );
}

interface PasswordFieldProps {
  show: boolean;
  editing: boolean;
  saved: boolean;
  busy: boolean;
  value: string;
  onChange: (password: string) => void;
  onEdit: () => void;
}

function PasswordField({
  show,
  editing,
  saved,
  busy,
  value,
  onChange,
  onEdit,
}: PasswordFieldProps) {
  if (show) {
    return (
      <label className={formStyles.label}>
        OBS password
        <input
          type="password"
          name="password"
          autoComplete="off"
          className={formStyles.field}
          disabled={busy}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
    );
  }

  if (!editing) return null;

  return (
    <div className={styles.credentialRow}>
      <span>{saved ? "Password saved" : "Password not saved"}</span>
      <Button quiet disabled={busy} onClick={onEdit}>
        Edit password
      </Button>
    </div>
  );
}

function ConnectionHelp({ address }: { address: string }) {
  return (
    <p className={styles.hint}>
      Check <strong>Tools → WebSocket Server Settings</strong> in OBS.
      {isLocalObsAddress(address) && " Allow local network access in your browser if asked."}
    </p>
  );
}
