import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Project, Style } from "../../shared/scene/scene.js";
import { coordinate } from "../obs/coordination.js";
import { resumeCredentials } from "../obs/preferences.js";
import { useObsConnection } from "../obs/use-obs-connection.js";
import type { Catalog } from "./obs/scenes.js";
import { useCatalog } from "./obs/use-catalog.js";
import { useWidgets } from "./persistence/use-widgets.js";
import { noScenes } from "./scene-context.js";

export type Workspace = "manual" | "obs";

const workspaceKey = "tinsl-workspace";

function initialWorkspace() {
  try {
    const last = localStorage.getItem(workspaceKey);
    const hasSaved = resumeCredentials() !== null;
    const resume = last !== "manual" && hasSaved;

    return { connect: hasSaved, resume, prompt: false };
  } catch {
    return { connect: false, resume: false, prompt: false };
  }
}

function rememberWorkspace(mode: Workspace) {
  try {
    localStorage.setItem(workspaceKey, mode);
  } catch {
    // The editor can still switch modes in memory.
  }
}

function useNavigation(initial: ReturnType<typeof initialWorkspace>, hasScenes: boolean) {
  const [screen, visit] = useState<Workspace>("manual");
  const [dialog, open] = useState(initial.prompt);
  const [welcome, setWelcome] = useState(initial.prompt);
  const pending = useRef(false);
  const requested = useRef(initial.resume);

  const canLeave = useCallback(
    () => !pending.current || window.confirm("Syncing with OBS. Leave before sync finishes?"),
    [],
  );

  const go = useCallback(
    (next: Workspace) => {
      if (next === "manual" && !canLeave()) return false;

      if (next === "obs" && !hasScenes) {
        open(true);
        return false;
      }

      requested.current = false;
      setWelcome(false);
      open(false);
      visit(next);
      rememberWorkspace(next);
      return true;
    },
    [canLeave, hasScenes],
  );

  return { screen, go, dialog, open, pending, canLeave, welcome, requested };
}

type Connection = ReturnType<typeof useObsConnection>;

type Navigation = ReturnType<typeof useNavigation>;

function useProgram(
  obs: Connection,
  catalog: Catalog | undefined,
  connected: boolean,
  notify: (message: string) => void,
) {
  const [live, setLive] = useState<{ client: Connection["session"]; name: string }>();

  const scenes = catalog?.entries ?? noScenes;

  const name =
    live?.client === obs.session && scenes.some((scene) => scene.name === live?.name)
      ? live?.name
      : catalog?.program;
  const program = catalog
    ? Math.max(
        0,
        scenes.findIndex((s) => s.name === name),
      )
    : 0;

  const { session, sourceVersion } = obs;

  useEffect(() => {
    if (!connected || !session || !sourceVersion) return;

    let cancelled = false;

    void session.client
      .request("GetCurrentProgramScene")
      .then(({ currentProgramSceneName }) => {
        if (cancelled || typeof currentProgramSceneName !== "string") return;

        setLive({ client: session, name: currentProgramSceneName });
        notify(`Program · ${currentProgramSceneName}`);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [connected, session, sourceVersion, notify]);

  return { program, scenes, scope: catalog?.scope ?? "" };
}

function useCredentials(obs: Connection, nav: Navigation, catalog: ReturnType<typeof useCatalog>) {
  const { go, open, requested } = nav;
  const { current, error, connected } = catalog;

  const owner = current?.owner;

  useEffect(() => {
    if (error || (requested.current && obs.status === "failed")) {
      open(true);
      return;
    }

    if (!connected || !owner || !requested.current) return;

    go("obs");
  }, [connected, owner, error, go, open, requested, obs.status]);

  function stop() {
    if (!go("manual")) return false;

    if (obs.status !== "idle") obs.disconnect();

    catalog.clearError();
    return true;
  }

  function connect(address: string, password: string, save: boolean) {
    catalog.clearError();
    requested.current = true;

    void obs.connect(address, password, save);
  }

  return { connect, stop, server: obs.address, wrong: obs.passwordRejected };
}

function useControl(obs: Connection, active: boolean) {
  const [writable, setWritable] = useState(true);
  const owner = active ? obs.session : undefined;

  useEffect(() => {
    if (!owner) return;

    return coordinate(owner, () => obs.sceneChange.current?.(), setWritable);
  }, [owner, obs.sceneChange]);

  return writable;
}

function useNotice() {
  const [notice, notify] = useState("");

  useEffect(() => {
    if (!notice) return;

    const timer = setTimeout(() => notify(""), 3200);

    return () => clearTimeout(timer);
  }, [notice]);

  return { notice, notify };
}

const dividerKey = "tinsl-navigation-height";

function savedHeight(): number | undefined {
  try {
    const value = Number(localStorage.getItem(dividerKey));
    return Number.isFinite(value) && value >= 32 ? value : undefined;
  } catch {
    return undefined;
  }
}

function useSidebar() {
  const [height, previewHeight] = useState(savedHeight);
  const [scenesOpen, showScenes] = useState(true);
  const [widgetsOpen, showWidgets] = useState(true);
  const widgetScroll = useRef(0);
  const [clipboard, copyStyle] = useState<Style>();
  const requestedScene = useRef<string | undefined>(undefined);

  function resize(value?: number) {
    previewHeight(value);

    try {
      if (value === undefined) localStorage.removeItem(dividerKey);
      else localStorage.setItem(dividerKey, String(value));
    } catch {
      // Keep the position for this tab when browser storage is unavailable.
    }
  }

  return {
    height,
    previewHeight,
    resize,
    scenesOpen,
    showScenes,
    clipboard,
    copyStyle,
    widgetScroll,
    widgetsOpen,
    showWidgets,
    requestedScene,
  };
}

interface Transfer {
  project: Project;
  name: string;
  commit?: { sceneKey: string; sourceId: string };
}

function useTransfer(nav: Navigation) {
  const [transfer, setTransfer] = useState<Transfer>();

  return {
    transfer,
    dismissTransfer: () => setTransfer(undefined),
    copyToScene(project: Project, name: string) {
      setTransfer({ project, name });
    },
    commitTransfer(sceneKey: string, sourceId: string) {
      setTransfer((current) =>
        current ? { ...current, commit: { sceneKey, sourceId } } : current,
      );
      nav.go("obs");
    },
  };
}

export function useSession() {
  const [initial] = useState(initialWorkspace);
  const obs = useObsConnection(initial.connect);

  const { notice, notify } = useNotice();
  const catalog = useCatalog(obs, notify);

  const { current, connected, loading, refresh } = catalog;

  const nav = useNavigation(initial, !!current);

  const auth = useCredentials(obs, nav, catalog);

  const list = useProgram(obs, current?.catalog, connected, notify);

  const writable = useControl(obs, connected && nav.screen === "obs");

  const widgets = useWidgets(() => (connected && list.scenes.length ? nav.go("obs") : false));
  const offline = nav.screen === "manual";
  const transfer = useTransfer(nav);
  const sidebar = useSidebar();

  const feed = useMemo(
    () =>
      current && connected
        ? {
            client: current.owner.client,
            catalog: current.catalog,
            frames: current.frames,
          }
        : null,
    [current, connected],
  );

  const busy =
    loading ||
    obs.collectionChanging ||
    obs.status === "connecting" ||
    obs.status === "reconnecting";

  return {
    ...nav,
    notice,
    notify,
    ...auth,
    writable,
    ...list,
    onAir: connected && obs.onAir,
    published: offline ? undefined : current?.catalog.published,
    complete: offline ? undefined : current?.catalog.complete,
    sidebar,
    obsScenes: obs.status === "idle" ? noScenes : list.scenes,
    video: current?.catalog,
    widgets,
    ...transfer,
    scenes: offline ? noScenes : list.scenes,
    feed,
    busy,
    connected,
    refresh,
    ratio: current ? current.catalog.width / current.catalog.height : 16 / 9,
    version: current?.version ?? 0,
    publisher: offline ? undefined : current?.publisher,
    history: offline ? widgets.current?.history : current?.history,
    start: () => nav.open(true),
    status: busy ? "retry" : obs.status,
    error: catalog.error || obs.error,
  };
}

export type Session = ReturnType<typeof useSession>;
