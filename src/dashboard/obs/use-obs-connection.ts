import { useCallback, useEffect, useRef, useState } from "react";
import { ObsClient, ObsPasswordError, parseAddress } from "./client.js";
import { requests } from "./features.js";
import {
  clearTabSession,
  resumeCredentials,
  saveAddress,
  saveConnection,
  savedAddress,
  savePassword,
  saveTabSession,
} from "./preferences.js";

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
  "InputSettingsChanged",
  "SceneListChanged",
  "SceneNameChanged",
  "SceneCreated",
  "SceneRemoved",
  "SceneItemListReindexed",
  "SceneItemEnableStateChanged",
  "SceneItemTransformChanged",
  "SceneItemCreated",
  "SceneItemRemoved",
]);

interface Retry {
  at: number;
  now: () => void;
}

interface ConnectionEvents {
  setRetry: (next?: Retry) => void;
  onEvent: (type: string, data: Record<string, unknown>) => void;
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
    setRetry,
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

    const now = () => {
      if (stopped || timer === undefined) return;
      window.clearTimeout(timer);
      timer = undefined;
      setRetry();
      void open();
    };

    timer = window.setTimeout(now, delay);
    setRetry({ at: Date.now() + delay, now });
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

      // A retry must not restore credentials the user removed during the session.
      if (!automatic) {
        savePassword(attempt.address, attempt.remember ? attempt.password : undefined);
        saveConnection(attempt.address, attempt.remember);
        saveTabSession(attempt.address, attempt.password);
      }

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

function useConnectionLifecycle(setRetry: ConnectionEvents["setRetry"]) {
  const [session, setSession] = useState<ObsSession | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>("idle");
  const [error, setError] = useState("");
  const [passwordRejected, setPasswordRejected] = useState(false);
  const { onAir, setOnAir } = useStreamStatus(session);
  const [sourceVersion, setSourceVersion] = useState(0);
  const [collectionChanging, setCollectionChanging] = useState(false);
  const running = useRef<() => void>(() => {});

  const sceneChange = useRef<((name?: string) => void) | null>(null);

  const onEvent = useCallback(
    (type: string, data: Record<string, unknown>) => {
      if (type === "CurrentSceneCollectionChanging") setCollectionChanging(true);
      if (type === "CurrentSceneCollectionChanged") setCollectionChanging(false);
      if (type === "StreamStateChanged") setOnAir(data.outputActive === true);
      if (type === "CurrentProgramSceneChanged") setSourceVersion((version) => version + 1);

      if (!SOURCE_EVENTS.has(type)) return;

      const scene = type === "SceneItemTransformChanged" ? data.sceneName : undefined;
      sceneChange.current?.(typeof scene === "string" ? scene : undefined);
    },
    [setOnAir],
  );

  const start = useCallback(
    (attempt: Attempt, automatic: boolean) => {
      running.current();
      setRetry();

      setSession(null);
      setError("");
      setPasswordRejected(false);
      setCollectionChanging(false);
      setStatus(automatic ? "reconnecting" : "connecting");

      const { stop, result } = connectWithRetry(attempt, automatic, {
        onEvent,
        setRetry,
        setSession,
        setStatus,
        setError,
        setPasswordRejected,
        setCollectionChanging,
      });
      running.current = stop;

      return result;
    },
    [onEvent, setRetry],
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
    onAir,
    sceneChange,
    collectionChanging,
    passwordRejected,
    setError,
    setStatus,
    setSession,
    setPasswordRejected,
  };
}

function useStreamStatus(session: ObsSession | null) {
  const [onAir, setOnAir] = useState<boolean>();

  useEffect(() => {
    setOnAir(undefined);
    if (!session) return;

    let cancelled = false;
    const { client } = session;

    async function refresh() {
      const names = await requests(client);
      if (cancelled || !names.has("GetStreamStatus")) return;

      const status = await client.request("GetStreamStatus");
      if (!cancelled) setOnAir((current) => current ?? status.outputActive === true);
    }

    void refresh().catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [session]);

  return { onAir: onAir === true, setOnAir };
}

export function useObsConnection(resume = true) {
  const [address, setAddress] = useState(savedAddress);
  const [retry, setRetry] = useState<Retry>();
  const {
    start,
    stop,
    status,
    error,
    session,
    sourceVersion,
    onAir,
    sceneChange,
    collectionChanging,
    passwordRejected,
    setError,
    setStatus,
    setSession,
    setPasswordRejected,
  } = useConnectionLifecycle(setRetry);

  async function connect(input: string, password: string, remember: boolean): Promise<boolean> {
    try {
      const normalized = parseAddress(input).href;
      saveAddress(normalized);
      setAddress(normalized);

      return await start({ address: normalized, password, remember }, false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Invalid OBS address");
      return false;
    }
  }

  function disconnect(): void {
    stop();
    setRetry(undefined);

    saveConnection(address, false);
    clearTabSession();

    setSession(null);
    setStatus("idle");
    setError("");
    setPasswordRejected(false);
  }

  useEffect(() => {
    const previous = resume ? resumeCredentials() : null;
    if (previous) void start(previous, true);

    return stop;
  }, [start, stop, resume]);

  return {
    address,
    retry,
    status,
    error,
    session,
    sourceVersion,
    onAir,
    sceneChange,
    collectionChanging,
    passwordRejected,
    connect,
    disconnect,
  };
}
