import { useEffect, useRef, useState } from "react";
import type { ObsSession, useObsConnection } from "../../obs/use-obs-connection.js";
import type { WorkspaceHistory } from "../use-history.js";
import type { StudioOutput } from "./output.js";
import type { Catalog } from "./scenes.js";
import type { watchScenes } from "./watch-scenes.js";

function newHistory(): WorkspaceHistory {
  return { back: [], forward: [] };
}

interface Current {
  owner: ObsSession;
  catalog: Catalog;
  publisher: StudioOutput;
  history: WorkspaceHistory;
  version: number;
  frames: Map<string, Promise<string>>;
}

export function useCatalog(
  obs: ReturnType<typeof useObsConnection>,
  notify: (message: string) => void,
  warn: (message: string) => void,
  warnSync: (message: string) => void,
) {
  const [current, install] = useState<Current>();
  const [error, fail] = useState("");
  const [loading, setLoading] = useState(false);
  const manual = useRef<() => void>(() => {});

  const { collectionChanging } = obs;
  const owner = collectionChanging ? null : obs.session;
  const { sceneChange } = obs;

  useEffect(() => {
    if (!owner) {
      // The same socket is reused after a collection change, but its old publisher is closed.
      setLoading(collectionChanging);
      return;
    }

    let initial = true;
    setLoading(true);
    fail("");

    function failed(cause: unknown) {
      setLoading(false);
      if (initial) fail(cause instanceof Error ? cause.message : "Could not read scenes.");
      else notify("Couldn’t sync scenes. Refresh scenes to retry.");
    }

    const accept = (catalog: Catalog, publisher: StudioOutput, requested: boolean) => {
      install((previous) => {
        const same = previous?.catalog.scope === catalog.scope;

        return {
          owner,
          frames: same && !requested && previous.owner === owner ? previous.frames : new Map(),
          catalog,
          publisher,
          history: same ? previous.history : newHistory(),
          version: same ? previous.version : (previous?.version ?? 0) + 1,
        };
      });

      if (requested || initial) warnSync("");
      if (requested && [...catalog.archives.values()].some((item) => item.fallback))
        warn("Missing image. Restored the last complete OBS version.");
      else if (!initial && requested) notify("Scenes refreshed");

      initial = false;
      setLoading(false);
    };

    let stopped = false;
    let watcher: ReturnType<typeof watchScenes> | undefined;

    void import("./watch-scenes.js").then(
      ({ watchScenes }) => {
        if (stopped) return;

        watcher = watchScenes(owner, accept, failed);
        sceneChange.current = watcher.schedule;
        manual.current = () => watcher?.schedule(undefined, true);
      },
      () => {
        if (!stopped) failed(new Error("Couldn’t load OBS tools. Reload to retry."));
      },
    );

    return () => {
      stopped = true;
      sceneChange.current = null;
      manual.current = () => {};
      watcher?.stop();
    };
  }, [owner, collectionChanging, sceneChange, notify, warn, warnSync]);

  return {
    current,
    connected: !!owner && owner === current?.owner && !loading && !error,
    error,
    loading,
    refresh: () => manual.current(),
    clearError: () => fail(""),
  };
}
