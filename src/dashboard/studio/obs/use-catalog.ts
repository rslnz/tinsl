import { useEffect, useRef, useState } from "react";
import type { ObsSession, useObsConnection } from "../../obs/use-obs-connection.js";
import type { WorkspaceHistory } from "../use-history.js";
import { StudioOutput } from "./output.js";
import { type Catalog, loadCatalog, updateTransforms } from "./scenes.js";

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

type Update = { name?: string; manual: boolean };

function watchScenes(
  owner: ObsSession,
  install: (catalog: Catalog, publisher: StudioOutput, manual: boolean) => void,
  fail: (error: unknown) => void,
) {
  let timer: number | undefined;
  let pending: Update | undefined;
  let deadline = 0;
  let catalog: Catalog | undefined;
  let publisher: StudioOutput | undefined;
  let reading = false;
  let stopped = false;

  function schedule(name?: string, manual = false) {
    if (!pending) deadline = performance.now() + (name ? 44 : 600);

    pending = {
      name: pending && pending.name !== name ? undefined : name,
      manual: manual || !!pending?.manual,
    };

    window.clearTimeout(timer);
    const delay = pending.manual
      ? 0
      : Math.min(pending.name ? 24 : 160, deadline - performance.now());
    timer = window.setTimeout(run, delay);
  }

  function changed(revision: number | undefined) {
    return publisher?.busy || publisher?.revision !== revision;
  }

  function read(update: Update) {
    if (catalog && update.name) return updateTransforms(owner.client, catalog, update.name);

    return loadCatalog(owner, update.manual ? undefined : catalog);
  }

  async function refresh(update: Update) {
    const revision = publisher?.revision;
    const next = await read(update);

    if (stopped || next === catalog) return;

    if (changed(revision)) {
      schedule(undefined, update.manual);
      return;
    }

    if (publisher && catalog?.scope === next.scope) {
      publisher.updateCatalog(next);
    } else {
      publisher?.close();
      publisher = new StudioOutput(owner, next);
      await publisher.restore();
      if (stopped) return;
    }

    catalog = next;
    install(next, publisher, update.manual);
  }

  async function run() {
    if (stopped || reading || !pending) return;

    if (publisher?.busy) {
      timer = window.setTimeout(run, 100);
      return;
    }

    const update = pending;
    pending = undefined;
    reading = true;

    try {
      await refresh(update);
    } catch (error) {
      if (!stopped) fail(error);
    } finally {
      reading = false;
      if (!stopped && pending) schedule();
    }
  }

  schedule(undefined, true);

  return {
    schedule,
    stop() {
      stopped = true;
      window.clearTimeout(timer);
      publisher?.close();
    },
  };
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

    const watcher = watchScenes(
      owner,
      (catalog, publisher, requested) => {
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
      },
      failed,
    );

    sceneChange.current = watcher.schedule;
    manual.current = () => watcher.schedule(undefined, true);

    return () => {
      sceneChange.current = null;
      manual.current = () => {};
      watcher.stop();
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
