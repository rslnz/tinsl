import { useCallback, useEffect, useRef, useState } from "react";
import { ObsClient, ObsPasswordError, parseAddress } from "./obs-client.js";
import {
  resumeAddress,
  saveConnection,
  savedAddress,
  savedPassword,
  savePassword,
} from "./obs-preferences.js";

type ConnectionStatus = "idle" | "connecting" | "connected" | "reconnecting" | "failed";

interface Attempt {
  address: string;
  password: string;
  remember: boolean;
}

export interface ObsSession {
  address: string;
  client: ObsClient;
}

const SOURCE_EVENTS = new Set([
  "CurrentSceneCollectionChanged",
  "InputCreated",
  "InputRemoved",
  "InputNameChanged",
  "SceneListChanged",
  "SceneNameChanged",
  "CurrentProgramSceneChanged",
  "SceneItemCreated",
  "SceneItemRemoved",
]);

interface ConnectionEvents {
  onEvent: (type: string) => void;
  setSession: (session: ObsSession | null) => void;
  setStatus: (status: ConnectionStatus) => void;
  setError: (error: string) => void;
  setPasswordRejected: (rejected: boolean) => void;
  setCollectionChanging: (changing: boolean) => void;
}

function connectWithRetry(
  attempt: Attempt,
  automatic: boolean,
  {
    onEvent,
    setSession,
    setStatus,
    setError,
    setPasswordRejected,
    setCollectionChanging,
  }: ConnectionEvents,
): { stop: () => void; result: Promise<boolean> } {
  let stopped = false;
  let timer: number | undefined;
  let delay = 1000;
  let client: ObsClient | undefined;

  const retry = () => {
    if (stopped) return;

    setSession(null);
    setCollectionChanging(false);
    setStatus("reconnecting");

    timer = window.setTimeout(() => void open(), delay);
    delay = Math.min(delay * 2, 30_000);
  };

  function failed(cause: unknown): void {
    if (stopped) return;

    const message = cause instanceof Error ? cause.message : "Unable to connect to OBS";

    setError(message);
    const rejected = cause instanceof ObsPasswordError;
    setPasswordRejected(rejected);

    if (automatic && !rejected && !message.startsWith("Local access is blocked")) retry();
    else setStatus("failed");
  }

  async function open(): Promise<boolean> {
    const next = new ObsClient();
    client = next;

    try {
      await next.connect(attempt.address, attempt.password, retry, onEvent);
      if (stopped) return false;

      savePassword(attempt.address, attempt.remember ? attempt.password : undefined);
      saveConnection(attempt.address, true);

      automatic = true;
      delay = 1000;

      setError("");
      setSession({ address: attempt.address, client: next });
      setStatus("connected");

      return true;
    } catch (cause) {
      next.close();
      failed(cause);
      return false;
    }
  }

  const stop = () => {
    stopped = true;
    window.clearTimeout(timer);
    client?.close();
  };

  return { stop, result: open() };
}

function useConnectionLifecycle() {
  const [session, setSession] = useState<ObsSession | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>("idle");
  const [error, setError] = useState("");
  const [passwordRejected, setPasswordRejected] = useState(false);
  const [sourceVersion, setSourceVersion] = useState(0);
  const [collectionChanging, setCollectionChanging] = useState(false);
  const running = useRef<() => void>(() => {});

  const onEvent = useCallback((type: string) => {
    if (type === "CurrentSceneCollectionChanging") setCollectionChanging(true);
    if (type === "CurrentSceneCollectionChanged") setCollectionChanging(false);
    if (SOURCE_EVENTS.has(type)) setSourceVersion((version) => version + 1);
  }, []);

  const start = useCallback(
    (attempt: Attempt, automatic: boolean) => {
      running.current();

      setSession(null);
      setError("");
      setPasswordRejected(false);
      setCollectionChanging(false);
      setStatus(automatic ? "reconnecting" : "connecting");

      const { stop, result } = connectWithRetry(attempt, automatic, {
        onEvent,
        setSession,
        setStatus,
        setError,
        setPasswordRejected,
        setCollectionChanging,
      });
      running.current = stop;

      return result;
    },
    [onEvent],
  );

  const stop = useCallback(() => {
    running.current();
    running.current = () => {};
  }, []);
  return {
    start,
    stop,
    status,
    error,
    session,
    sourceVersion,
    collectionChanging,
    passwordRejected,
    setError,
    setStatus,
    setSession,
    setPasswordRejected,
  };
}

export function useObsConnection() {
  const [address, setAddress] = useState(savedAddress);
  const {
    start,
    stop,
    status,
    error,
    session,
    sourceVersion,
    collectionChanging,
    passwordRejected,
    setError,
    setStatus,
    setSession,
    setPasswordRejected,
  } = useConnectionLifecycle();

  async function connect(input: string, password: string, remember: boolean): Promise<boolean> {
    try {
      const normalized = parseAddress(input).href;
      saveConnection(normalized, false);
      setAddress(normalized);

      return await start({ address: normalized, password, remember }, false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Invalid OBS address");
      return false;
    }
  }

  function disconnect(): void {
    stop();

    saveConnection(address, false);

    setSession(null);
    setStatus("idle");
    setError("");
    setPasswordRejected(false);
  }

  function forgetPassword(input: string): void {
    savePassword(input);
    if (parseAddress(input).href !== parseAddress(address).href) return;
    // Stop retries with the forgotten credential.
    disconnect();
  }

  useEffect(() => {
    const previous = resumeAddress();
    if (previous) {
      const password = savedPassword(previous);
      if (password !== undefined) void start({ address: previous, password, remember: true }, true);
    }

    return stop;
  }, [start, stop]);

  return {
    address,
    status,
    error,
    session,
    sourceVersion,
    collectionChanging,
    passwordRejected,
    connect,
    disconnect,
    forgetPassword,
  };
}
