import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Project, Style } from "../../shared/scene/scene.js";
import type { Cutout } from "../../shared/widget/cutouts.js";
import { resumeCredentials } from "../obs/preferences.js";
import { useObsConnection } from "../obs/use-obs-connection.js";
import { writableDraftKey } from "./obs/drafts.js";
import { useCatalog } from "./obs/use-catalog.js";
import { obsBusy, useControl, useCredentials, useProgram } from "./obs/use-obs-session.js";
import { useWidgets } from "./persistence/use-widgets.js";
import { widgetChanged } from "./persistence/widget-storage.js";
import { noScenes } from "./scene-context.js";
import type { DocumentState } from "./use-history.js";

export type Workspace = "manual" | "obs";

const workspaceKey = "tinsl-workspace";

function initialWorkspace(dock: boolean) {
  try {
    const last = localStorage.getItem(workspaceKey);
    const hasSaved = resumeCredentials() !== null;
    const resume = (dock || last !== "manual") && hasSaved;

    return { connect: hasSaved, resume };
  } catch {
    return { connect: false, resume: false };
  }
}

function rememberWorkspace(mode: Workspace) {
  try {
    localStorage.setItem(workspaceKey, mode);
  } catch {
    // The editor can still switch modes in memory.
  }
}

function useWorkspaceMode(
  initial: ReturnType<typeof initialWorkspace>,
  hasScenes: boolean,
  dock: boolean,
) {
  const [screen, visit] = useState<Workspace>("manual");
  const [dialog, open] = useState(false);
  const [resuming, setResuming] = useState(initial.resume && !dock);
  const pending = useRef(false);
  const requested = useRef<"resume" | "connect" | null>(initial.resume ? "resume" : null);
  const preferScenes = useRef(initial.resume);

  const canLeave = useCallback(
    () => !pending.current || window.confirm("Syncing with OBS. Leave before sync finishes?"),
    [],
  );

  // Automatic fallback changes the visible workspace only.
  const activate = useCallback((next: Workspace) => {
    requested.current = null;
    setResuming(false);
    open(false);
    visit(next);
  }, []);

  const cancelResume = useCallback(() => {
    if (requested.current === "resume") requested.current = null;
    setResuming(false);
  }, []);

  const editWidget = useCallback(
    (change?: { before: DocumentState; after: DocumentState }) => {
      if (dock || screen !== "manual" || requested.current === "connect") return;

      cancelResume();
      if (!preferScenes.current) return;
      if (change && !widgetChanged(change.before, change.after)) return;

      preferScenes.current = false;
      rememberWorkspace("manual");
    },
    [cancelResume, dock, screen],
  );

  const go = useCallback(
    (next: Workspace) => {
      if (next === "manual" && !canLeave()) return false;

      if (next === "obs" && !hasScenes) {
        open(true);
        return false;
      }

      activate(next);
      preferScenes.current = next === "obs";
      if (!dock) rememberWorkspace(next);
      return true;
    },
    [activate, canLeave, dock, hasScenes],
  );

  return {
    screen,
    resuming,
    go,
    dialog,
    open,
    pending,
    requested,
    activate,
    cancelResume,
    editWidget,
  };
}

type WorkspaceMode = ReturnType<typeof useWorkspaceMode>;

function useNotice() {
  const [notice, notify] = useState("");
  const [warning, warn] = useState("");
  const [syncWarning, warnSync] = useState("");

  useEffect(() => {
    if (!notice) return;

    const timer = setTimeout(() => notify(""), 3200);

    return () => clearTimeout(timer);
  }, [notice]);

  return { alerts: { syncWarning, warning, notice, warnSync, warn }, warnSync, warn, notify };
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
  const [height, setHeight] = useState(savedHeight);
  const widgetScroll = useRef(0);
  const [cutoutClipboard, copyCutout] = useState<Cutout>();
  const [clipboard, copyStyle] = useState<Style>();
  const requestedScene = useRef<string | undefined>(undefined);

  function resize(value?: number) {
    setHeight(value);

    try {
      if (value === undefined) localStorage.removeItem(dividerKey);
      else localStorage.setItem(dividerKey, String(value));
    } catch {
      // Keep the position for this tab when browser storage is unavailable.
    }
  }

  return {
    height,
    resize,
    cutoutClipboard,
    copyCutout,
    clipboard,
    copyStyle,
    widgetScroll,
    requestedScene,
  };
}

interface Transfer {
  project: Project;
  name: string;
  commit?: { sceneKey: string; sourceId: string };
}

function useTransfer(nav: WorkspaceMode) {
  const [transfer, setTransfer] = useState<Transfer>();

  return {
    transfer,
    dismissTransfer: () => setTransfer(undefined),
    copyToScene(project: Project, name: string) {
      setTransfer({ project, name });
    },
    commitTransfer(sceneKey: string, sourceId: string) {
      if (!nav.go("obs")) return;
      setTransfer((current) =>
        current ? { ...current, commit: { sceneKey, sourceId } } : current,
      );
    },
  };
}

function useDraftKeys(scope: string, dock: boolean, offline: boolean) {
  const primary = dock ? `dock-project-${scope}` : `project-${scope}`;
  const key = useMemo(() => writableDraftKey(primary), [primary]);
  return {
    obsDraftKey: key,
    draftKey: offline ? "" : key,
    alternateDraft: !!scope && key !== primary,
  };
}

function useWidgetFallback(
  dock: boolean,
  { screen, requested, activate }: WorkspaceMode,
  { reconnecting, retry }: ReturnType<typeof useCredentials>,
  { transfer, dismissTransfer }: ReturnType<typeof useTransfer>,
) {
  useLayoutEffect(() => {
    if (!dock && reconnecting) {
      // Only a failed resume or a lost connection cancels navigation to OBS.
      // Loading a scene collection can also make the catalog temporarily unavailable.
      if (screen === "obs" || (retry && requested.current)) activate("manual");
      if (transfer) dismissTransfer();
    }
  }, [dock, screen, reconnecting, retry, requested, transfer, dismissTransfer, activate]);
}

function usePreviewFeed({
  current,
  connected,
}: Pick<ReturnType<typeof useCatalog>, "current" | "connected">) {
  return useMemo(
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
}

export function useSession(dock = false) {
  const [initial] = useState(() => initialWorkspace(dock));
  const obs = useObsConnection(initial.connect);

  const notices = useNotice();
  const { notify, warn } = notices;
  const catalog = useCatalog(obs, notify, warn, notices.warnSync);

  const { current, connected, loading, refresh } = catalog;
  const nav = useWorkspaceMode(initial, !!current, dock);
  const auth = useCredentials(obs, nav, catalog);
  const list = useProgram(obs, current?.catalog, connected, notify);
  const writable = useControl(obs, connected);

  const widgets = useWidgets(
    () => (connected && list.scenes.length ? nav.go("obs") : false),
    nav.editWidget,
    notify,
    !dock,
  );

  const offline = nav.screen === "manual";
  const transfer = useTransfer(nav);
  const sidebar = useSidebar();

  useWidgetFallback(dock, nav, auth, transfer);

  const busy = loading || obsBusy(obs);
  const keys = useDraftKeys(list.scope, dock, offline);

  const { requested: _requested, activate: _activate, open: _open, ...workspace } = nav;
  return {
    ...workspace,
    dock,
    obsHistory: current?.history,
    ...keys,
    ...notices,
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
    feed: usePreviewFeed(catalog),
    busy,
    connected,
    refresh,
    ratio: current ? current.catalog.width / current.catalog.height : 16 / 9,
    version: current?.version ?? 0,
    publisher: current?.publisher,
    history: offline ? widgets.current?.history : current?.history,
    start: () => nav.open(true),
    status: busy ? "retry" : obs.status,
    error: catalog.error || obs.error,
  };
}

export type Session = ReturnType<typeof useSession>;
