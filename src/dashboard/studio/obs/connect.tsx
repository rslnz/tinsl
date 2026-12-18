import { type ReactNode, useEffect, useRef, useState } from "react";
import { parseAddress } from "../../obs/client.js";
import { DEFAULT_OBS_ADDRESS, savedPassword } from "../../obs/preferences.js";
import { Button } from "../../ui/button.js";
import { IconButton } from "../../ui/icon-button.js";
import { IconArrowRight, IconClose, IconEye, IconEyeOff, IconWarning } from "../../ui/icons.js";
import { useSheet } from "../../ui/use-sheet.js";
import type { Session } from "../session.js";
import s from "./connect.module.css";
import { Help } from "./help.js";

function formatAddress(href: string) {
  return href.replace(/^ws:\/\//, "").replace(/\/$/, "");
}

function passwordFor(input: string) {
  const value = input.trim();
  return savedPassword(value.includes("://") ? value : `ws://${value}`);
}

function serverIssue(message: string) {
  if (!message) return "";
  if (message.startsWith("Local access is blocked")) return "Access blocked";

  if (message.includes("WebSocket address") || message === "Invalid OBS address")
    return "Invalid address";

  if (
    message.startsWith("Unable to connect to OBS") ||
    message === "OBS connection closed" ||
    message === "OBS connection timed out"
  )
    return "Can’t reach OBS";

  return "Connection failed";
}

function Field({
  id,
  label,
  help,
  issue,
  children,
}: {
  id: string;
  label: string;
  help: string;
  issue: string;
  children: ReactNode;
}) {
  return (
    <div>
      <div className={s.line}>
        <label htmlFor={id}>{label}</label>
        <Help label={id === "obs-address" ? "Connection help" : "Find password"}>{help}</Help>

        {issue && (
          <span id={`${id}-error`} className={s.error} role="alert">
            {issue}
          </span>
        )}
      </div>

      <div className={s.field}>{children}</div>
    </div>
  );
}

function useServer(session: Session) {
  const [address, setAddress] = useState(() => formatAddress(session.server));
  const [invalid, setInvalid] = useState(false);

  const [password, type] = useState(() => savedPassword(session.server) ?? "");
  const [remember, save] = useState(() => savedPassword(session.server) !== undefined);

  const [dismissed, dismiss] = useState(false);

  const error = session.busy || dismissed ? "" : session.error;
  const wrong = !!error && session.wrong;
  const issue = invalid ? "Invalid address" : serverIssue(wrong ? "" : error);

  function changeAddress(value: string) {
    // Never send a prefilled OBS password to a different server.
    const stored = passwordFor(value);

    if (stored !== undefined || password === passwordFor(address)) {
      type(stored ?? "");
      save(stored !== undefined);
    }

    setInvalid(false);
    dismiss(true);
    setAddress(value);
  }

  function submit() {
    if (session.busy) return;

    const raw = address.trim();
    if (!raw) {
      setAddress(formatAddress(DEFAULT_OBS_ADDRESS));
      setInvalid(false);
      dismiss(false);
      session.connect(DEFAULT_OBS_ADDRESS, password, remember);
      return;
    }

    try {
      const next = parseAddress(raw.includes("://") ? raw : `ws://${raw}`).href;
      setInvalid(false);
      dismiss(false);
      session.connect(next, password, remember);
    } catch {
      setInvalid(true);
    }
  }

  return {
    address,
    invalid,
    changeAddress,
    issue,
    error,
    wrong,
    remember,
    save,
    password,
    type,
    dismiss,
    submit,
  };
}

function Endpoint({ server, busy }: { server: ReturnType<typeof useServer>; busy: boolean }) {
  const { address, changeAddress, invalid, issue, error } = server;
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (invalid) input.current?.focus();
  }, [invalid]);

  const help =
    issue === "Invalid address"
      ? "Enter a host and port, e.g. 127.0.0.1:4455."
      : issue && issue !== "Can’t reach OBS"
        ? error
        : "In OBS, open Tools → WebSocket Server Settings. Enable the server and check the address and local network access.";

  return (
    <Field id="obs-address" label="Server" help={help} issue={issue}>
      <input
        ref={input}
        id="obs-address"
        aria-label="Server address"
        aria-invalid={invalid}
        aria-describedby={issue ? "obs-address-error" : undefined}
        placeholder={formatAddress(DEFAULT_OBS_ADDRESS)}
        value={address}
        disabled={busy}
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => changeAddress(e.target.value)}
        onBlur={() => {
          if (!address.trim()) changeAddress(formatAddress(DEFAULT_OBS_ADDRESS));
        }}
      />
    </Field>
  );
}

function Credentials({ server, busy }: { server: ReturnType<typeof useServer>; busy: boolean }) {
  const { wrong, password, type, dismiss, remember, save } = server;

  const [show, reveal] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (window.innerHeight >= 360) input.current?.focus();
  }, []);

  useEffect(() => {
    if (wrong) input.current?.select();
  }, [wrong]);

  return (
    <>
      <Field
        id="obs-password"
        label="Password"
        help="OBS → Tools → WebSocket Server Settings → Show Connect Info"
        issue={wrong ? "Incorrect password" : ""}
      >
        <input
          id="obs-password"
          ref={input}
          autoComplete="current-password"
          disabled={busy}
          type={show ? "text" : "password"}
          value={password}
          onChange={(e) => {
            type(e.target.value);

            if (wrong) dismiss(true);
          }}
          aria-invalid={wrong}
          aria-describedby={wrong ? "obs-password-error" : undefined}
        />
        <IconButton
          quiet
          className={s.reveal}
          disabled={busy}
          onClick={() => reveal(!show)}
          title={show ? "Hide password" : "Show password"}
        >
          {show ? <IconEyeOff /> : <IconEye />}
        </IconButton>
      </Field>

      <label className={s.remember}>
        <input
          type="checkbox"
          disabled={busy}
          checked={remember}
          onChange={(e) => save(e.target.checked)}
        />
        Remember password
      </label>
    </>
  );
}

export function Connect({ session }: { session: Session }) {
  const server = useServer(session);

  return (
    <div className={s.connection} data-compact={useSheet()}>
      <div className={s.heading}>
        <h1>Connect OBS</h1>
        {session.dock ? (
          session.busy && (
            <Button quiet onClick={session.stop}>
              Cancel
            </Button>
          )
        ) : (
          <IconButton quiet title="Close" onClick={session.stop}>
            <IconClose size={16} />
          </IconButton>
        )}
      </div>

      <form
        className={s.body}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          server.submit();
        }}
      >
        <Endpoint server={server} busy={session.busy} />
        <Credentials server={server} busy={session.busy} />

        {server.issue === "Access blocked" && (
          <div className={s.notice} role="alert">
            <IconWarning size={16} className={s.noticeIcon} />
            <div className={s.noticeBody}>
              <strong>Browser blocked local access</strong>
              <p>
                Allow access to apps on this device or your local network in browser site settings
                (icon next to the address bar), then try again.
              </p>
            </div>
          </div>
        )}

        <Button variant="primary" type="submit" className={s.cta} disabled={session.busy}>
          {session.busy ? "Connecting…" : server.error ? "Try again" : "Connect"}
          <IconArrowRight size={16} />
        </Button>
      </form>
      {session.welcome && (
        <Button quiet className={s.skip} onClick={session.stop}>
          Continue without OBS
        </Button>
      )}
    </div>
  );
}
