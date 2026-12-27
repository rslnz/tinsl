import type { ObsSession } from "../../obs/use-obs-connection.js";
import { StudioOutput } from "./output.js";
import { type Catalog, loadCatalog, updateTransforms } from "./scenes.js";

type Update = { name?: string; manual: boolean };

function scheduleScenes(
  busy: () => boolean,
  refresh: (update: Update) => Promise<void>,
  fail: (error: unknown) => void,
) {
  let timer: number | undefined;
  let pending: Update | undefined;
  let deadline = 0;
  let reading = false;
  let stopped = false;

  function arm() {
    if (!pending) return;
    window.clearTimeout(timer);
    const delay = pending.manual
      ? 0
      : Math.min(pending.name ? 24 : 160, deadline - performance.now());
    timer = window.setTimeout(run, delay);
  }

  function schedule(name?: string, manual = false) {
    if (!pending) deadline = performance.now() + (name ? 44 : 600);

    pending = {
      name: pending && pending.name !== name ? undefined : name,
      manual: manual || !!pending?.manual,
    };

    arm();
  }

  async function run() {
    if (stopped || reading || !pending) return;

    if (busy()) {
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
      if (!stopped && pending) arm();
    }
  }

  return {
    schedule,
    stop() {
      stopped = true;
      window.clearTimeout(timer);
    },
  };
}

export function watchScenes(
  owner: ObsSession,
  install: (catalog: Catalog, publisher: StudioOutput, manual: boolean) => void,
  fail: (error: unknown) => void,
) {
  let catalog: Catalog | undefined;
  let publisher: StudioOutput | undefined;
  let stopped = false;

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
      queue.schedule(undefined, update.manual);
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

  const queue = scheduleScenes(() => !!publisher?.busy, refresh, fail);
  queue.schedule(undefined, true);

  return {
    schedule: queue.schedule,
    stop() {
      stopped = true;
      queue.stop();
      publisher?.close();
    },
  };
}
