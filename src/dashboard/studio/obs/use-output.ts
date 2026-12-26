import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { UnsupportedDecorations, versioned } from "../../../shared/decoration-format.js";
import { batchesFor } from "../../../shared/scene/output.js";
import type { Project } from "../../../shared/scene/scene.js";
import { empty, hasUnsavedChanges, sceneSnapshots, write } from "../persistence/storage.js";
import type { Session } from "../session.js";
import { useAutoApply } from "./auto-apply.js";
import { loadOutputs, outputKey, savedDraft } from "./drafts.js";
import { sameProject } from "./merge-published.js";
import { followOutput } from "./reconcile.js";
import { useSyncWarning } from "./sync-status.js";

export type SyncMode = "edit" | "automatic" | "resume";

export type Output = { project: Project; hidden: boolean; muted?: string[] };

type Outputs = Record<number, Output>;

type OutputCatalog = Pick<Session, "scope" | "obsScenes" | "video" | "publisher">;

function readOutputs({ scope, obsScenes, video, publisher }: OutputCatalog) {
  return loadOutputs({ scope, scenes: obsScenes, published: video?.published }, publisher);
}

function followScenes(
  old: Session["scenes"],
  scenes: Session["scenes"],
  outputs: Outputs,
  video: Session["video"],
) {
  const next = { ...outputs };
  let changed = false;
  const previous = new Map(old.map((scene) => [scene.key, scene]));

  for (const [i, scene] of scenes.entries()) {
    const output = outputs[i];
    if (!output) continue;

    const before = previous.get(scene.key);
    next[i] = followOutput(output, scene, before, video);

    if (next[i] !== output) changed = true;
  }

  return { next, changed };
}

function useFollow(
  connected: boolean,
  { scenes, publisher, video }: Pick<Session, "scenes" | "publisher" | "video">,
  outputs: Outputs,
  saving: boolean,
  commit: (next: Outputs, mode: SyncMode) => Promise<void>,
) {
  const synced = useRef<Session["scenes"]>(undefined);
  const owner = useRef<Session["publisher"]>(undefined);
  const previous = useRef(scenes);

  useEffect(() => {
    if (!connected || !publisher || saving || publisher.busy || synced.current === scenes) return;

    const resume = owner.current !== publisher;
    owner.current = publisher;
    synced.current = scenes;
    const old = previous.current;
    previous.current = scenes;

    const { next, changed } = followScenes(old, scenes, outputs, video);

    if (resume && Object.keys(outputs).length) void commit(next, "resume");
    else if (changed) void commit(next, "automatic");
  }, [connected, publisher, outputs, saving, scenes, commit, video]);
}

function updateOutput(outputs: Outputs, index: number, value?: Output): Outputs {
  const copy = { ...outputs };
  if (value) copy[index] = value;
  else delete copy[index];
  return copy;
}

async function withLock(scope: string, apply: () => Promise<void>) {
  if (navigator.locks) await navigator.locks.request(`tinsl:${scope}`, apply);
  else await apply();
}

function storeOutput(key: string, output?: Output) {
  return write(key, output ? { ...output, project: versioned(output.project) } : null);
}

function reportSyncError(
  error: unknown,
  warn: (message: string) => void,
  warnSync: (message: string) => void,
) {
  if (error instanceof UnsupportedDecorations) return warn(error.message);
  warnSync(error instanceof Error ? error.message : "Unable to update OBS.");
}

function useCommit(
  session: OutputCatalog & Pick<Session, "scenes" | "warn" | "warnSync" | "writable" | "connected">,
  connected: boolean,
) {
  const { obsScenes: scenes, scope, publisher, warn, warnSync, writable } = session;

  const [outputs, store] = useState<Outputs>(() => readOutputs(session));
  const [failed, setFailed] = useState(0);

  const [saving, setSaving] = useState(false);
  const [catalog, setCatalog] = useState(scenes);

  if (catalog !== scenes) {
    setCatalog(scenes);
    store(readOutputs(session));
  }

  const send = useCallback(
    async (next: Outputs, target: NonNullable<Session["publisher"]>, mode: SyncMode) => {
      for (const [i, entry] of scenes.entries()) {
        const value = next[i];
        if (mode === "resume" && value && value === outputs[i]) {
          await target.align(entry);
          continue;
        }

        if (value === outputs[i]) continue;

        const key = outputKey(i, { scope, scenes });
        await target.sync(entry, value, outputs[i], mode);

        const saved = value && (target.restored(entry, value) ?? value);
        store((current) => updateOutput(current, i, saved));

        if (!(await storeOutput(key, saved))) warn("OBS updated. Local changes not saved.");
      }
    },
    [outputs, warn, scenes, scope],
  );

  const commit = useCallback(
    async (next: Outputs, mode: SyncMode = "edit") => {
      if (!session.connected || !publisher || publisher.busy || !writable) return;

      publisher.busy = true;
      publisher.revision++;
      setSaving(true);

      try {
        await withLock(scope, () => send(next, publisher, mode));
        warnSync("");
      } catch (error) {
        setFailed((n) => n + 1);

        reportSyncError(error, warn, warnSync);
      } finally {
        publisher.busy = false;
        setSaving(false);
      }
    },
    [session.connected, publisher, send, warn, warnSync, writable, scope],
  );

  useFollow(connected && writable, session, outputs, saving, commit);

  return { saving, commit, outputs, failed };
}

function useDraftOutput(project: Project, session: Session) {
  const { scenes } = session;
  const connected = session.connected && session.screen === "obs";

  const { outputs, commit, saving, failed } = useCommit(session, connected);

  const drafts = useMemo(() => sceneSnapshots(project, scenes.length), [project, scenes.length]);
  const changes = useMemo(
    () => drafts.flatMap((d, i) => (!sameProject(d, outputs[i]?.project ?? empty) ? [i] : [])),
    [drafts, outputs],
  );

  const apply = useCallback(
    (ids: number[]) => {
      const next = { ...outputs };

      for (const id of ids) {
        const project = drafts[id];
        if (!project) continue;

        if (!batchesFor(project).size) delete next[id];
        else
          next[id] = { project, hidden: outputs[id]?.hidden ?? false, muted: outputs[id]?.muted };
      }

      void commit(next);
    },
    [outputs, drafts, commit],
  );

  return { outputs, saving, failed, connected, changes, apply };
}

function useDraftSave(
  {
    draftKey: key,
    scenes,
    writable,
    history,
  }: Pick<Session, "draftKey" | "scenes" | "writable" | "history">,
  outputs: Outputs,
) {
  const doc = history?.last;
  const [issue, error] = useState(() => hasUnsavedChanges(key));

  useEffect(() => {
    if (!key || !writable || !doc || doc !== history?.last) return;

    let active = true;

    void write(key, savedDraft(doc, scenes, outputs)).then((saved) => {
      if (active) error(!saved);
    });

    return () => {
      active = false;
    };
  }, [key, doc, scenes, history, writable, outputs]);

  return issue;
}

export function useOutput(scene: number, project: Project, edited: string[], session: Session) {
  const { connected, saving, failed, changes, apply, outputs } = useDraftOutput(project, session);
  const { auto, enable, queued, retryOrStop } = useAutoApply({
    notify: session.warn,
    scenes: session.scenes,
    scope: session.scope,
    connected,
    writable: session.writable,
    saving,
    edited,
    changes,
    apply,
  });

  const issue = useDraftSave(session, outputs);
  const syncing = saving || (connected && queued);
  useSyncWarning(syncing, session.pending);

  useEffect(() => {
    if (failed) retryOrStop();
  }, [failed, retryOrStop]);

  return { session, scene, connected, outputs, changes, apply, auto, enable, syncing, issue };
}

export type State = ReturnType<typeof useOutput>;
