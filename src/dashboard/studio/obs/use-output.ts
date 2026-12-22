import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { UnsupportedDecorations, versioned } from "../../../shared/decoration-format.js";
import { batchesFor } from "../../../shared/scene/output.js";
import { blank, type Project } from "../../../shared/scene/scene.js";
import { visibleDecoration } from "../../../shared/scene/widget.js";
import { empty, hasUnsavedChanges, sceneSnapshots, write } from "../persistence/storage.js";
import type { Session } from "../session.js";
import { useAutoApply } from "./auto-apply.js";
import { loadOutputs, outputKey, savedDraft } from "./drafts.js";
import { sameProject } from "./merge-published.js";
import { followOutput } from "./reconcile.js";
import { useSyncWarning } from "./sync-status.js";

export type SyncMode = "edit" | "automatic" | "resume";

export type Output = { project: Project; hidden: boolean; muted?: string[] };

export type Outputs = Record<number, Output>;

interface ImportBatch {
  prepare: () => Promise<void>;
  check: () => void;
  pending: Set<number>;
}

function readOutputs(session: Session) {
  return loadOutputs(
    { ...session, scenes: session.obsScenes, published: session.video?.published },
    session.publisher,
  );
}

function followScenes(
  old: Session["scenes"],
  scenes: Session["scenes"],
  outputs: Outputs,
  video: Session["video"],
) {
  const next = { ...outputs };
  let changed = false;

  for (const [i, scene] of scenes.entries()) {
    const output = outputs[i];
    if (!output) continue;

    const before = old.find((entry) => entry.key === scene.key);
    next[i] = followOutput(output, scene, before, video);

    if (next[i] !== output) changed = true;
  }

  return { next, changed };
}

function useFollow(
  connected: boolean,
  { scenes, publisher, video }: Session,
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

function useCommit(session: Session, connected: boolean) {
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
    async (
      next: Outputs,
      target: NonNullable<Session["publisher"]>,
      mode: SyncMode,
      batch?: ImportBatch,
    ) => {
      for (const [i, entry] of scenes.entries()) {
        const value = next[i];
        if (mode === "resume" && value && value === outputs[i]) {
          await target.align(entry);
          continue;
        }

        if (value === outputs[i]) continue;

        batch?.check();
        const key = outputKey(i, { scope, scenes });
        await target.sync(entry, value, outputs[i], mode);

        batch?.pending.delete(i);
        const saved = value && (target.restored(entry, value) ?? value);
        store((current) => updateOutput(current, i, saved));

        if (!(await storeOutput(key, saved))) warn("OBS updated. Local changes not saved.");
      }
    },
    [outputs, warn, scenes, scope],
  );

  const commit = useCallback(
    async (next: Outputs, mode: SyncMode = "edit", batch?: ImportBatch) => {
      if (!session.connected || !publisher || publisher.busy || !writable) {
        if (batch) throw Error("OBS is busy. Try again.");
        return;
      }

      publisher.busy = true;
      publisher.revision++;
      setSaving(true);

      try {
        const apply = async () => {
          await batch?.prepare();
          await send(next, publisher, mode, batch);
        };

        await withLock(scope, apply);
        warnSync("");
      } catch (error) {
        if (batch) throw error;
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

function useDraftOutput(scene: number, project: Project, session: Session) {
  const { scenes } = session;
  const connected = session.connected && session.screen === "obs";

  const controls = useCommit(session, connected);

  const { outputs, commit } = controls;
  const applied = outputs[scene];

  const drafts = useMemo(() => sceneSnapshots(project, scenes.length), [project, scenes.length]);
  const changes = useMemo(
    () => drafts.flatMap((d, i) => (!sameProject(d, outputs[i]?.project ?? empty) ? [i] : [])),
    [drafts, outputs],
  );

  const draft = scene === blank ? project : (drafts[scene] ?? empty);
  const visible = draft.items.some(visibleDecoration);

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

  return { ...controls, connected, changes, applied, draft, scene, visible, apply, session };
}

function useDraftSave({ draftKey: key, scenes, writable, history }: Session, outputs: Outputs) {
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
  const state = useDraftOutput(scene, project, session);
  const { connected, saving, failed, changes, apply } = state;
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

  const issue = useDraftSave(session, state.outputs);
  const syncing = saving || (connected && queued);
  useSyncWarning(syncing, session.pending);

  useEffect(() => {
    if (failed) retryOrStop();
  }, [failed, retryOrStop]);

  return { ...state, auto, enable, syncing, issue };
}

export type State = ReturnType<typeof useOutput>;
