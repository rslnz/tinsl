import { useEffect, useState } from "react";
import { coordinate } from "../../obs/coordination.js";
import type { useObsConnection } from "../../obs/use-obs-connection.js";
import { noScenes } from "../scene-context.js";
import type { Workspace } from "../session.js";
import type { Catalog } from "./scenes.js";
import type { useCatalog } from "./use-catalog.js";

type Connection = ReturnType<typeof useObsConnection>;

interface WorkspaceControl {
  screen: Workspace;
  requested: { current: "resume" | "connect" | null };
  go: (next: Workspace) => boolean;
  open: (show: boolean) => void;
  activate: (next: Workspace) => void;
  cancelResume: () => void;
}

export function obsBusy(obs: Connection) {
  return obs.collectionChanging || obs.status === "connecting" || obs.status === "reconnecting";
}

export function useProgram(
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

export function useCredentials(
  obs: Connection,
  nav: WorkspaceControl,
  catalog: ReturnType<typeof useCatalog>,
) {
  const { activate, cancelResume, go, open, requested, screen } = nav;
  const { current, error, connected } = catalog;
  const owner = current?.owner;

  useEffect(() => {
    if (error || obs.status === "failed") {
      const reopen = requested.current !== null || (error && screen === "obs");
      cancelResume();
      if (reopen) open(true);
      return;
    }

    if (!connected || !owner || !requested.current) return;

    if (requested.current === "resume") activate("obs");
    else go("obs");
  }, [connected, owner, error, activate, cancelResume, go, open, requested, screen, obs.status]);

  function stop() {
    if (!go("manual")) return false;
    if (obs.status !== "idle") obs.disconnect();
    catalog.clearError();
    return true;
  }

  function connect(address: URL, password: string, save: boolean) {
    catalog.clearError();
    requested.current = "connect";
    void obs.connect(address, password, save);
  }

  return {
    credentials: { connect, server: obs.address, wrong: obs.passwordRejected },
    stop,
    retry: obs.retry,
    reconnecting: obs.status === "reconnecting",
    waiting:
      obs.status === "reconnecting" ||
      (obs.status === "idle" && !!requested.current) ||
      (obs.status === "connected" && !error),
  };
}

export function useControl(obs: Connection, active: boolean) {
  const [writable, setWritable] = useState(true);
  const owner = active ? obs.session : undefined;

  useEffect(() => {
    if (!owner) return;

    return coordinate(owner, () => obs.sceneChange.current?.(), setWritable);
  }, [owner, obs.sceneChange]);

  return writable;
}
