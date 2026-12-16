import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { batchesFor } from "../../../shared/scene/output.js";
import { blank, type Project } from "../../../shared/scene/scene.js";
import { groups } from "../canvas/player.js";
import { empty, snapshot, write } from "../persistence/storage.js";
import type { Session } from "../session.js";
import { useAutoApply } from "./auto-apply.js";
import { loadOutputs, outputKey } from "./drafts.js";
import { sameProject } from "./merge-published.js";
import { followOutput } from "./reconcile.js";
import { useSyncWarning } from "./sync-status.js";

export type SyncMode = "edit" | "automatic" | "resume";

export type Output = { project: Project; hidden: boolean; muted?: string[] };

type Outputs = Record<number, Output>;

function followScenes(old: Session["scenes"], scenes: Session["scenes"], outputs: Outputs) {
  const next = { ...outputs };
  let changed = false;

  for (const [i, scene] of scenes.entries()) {
    const output = outputs[i];
    if (!output) continue;

    const before = old.find((entry) => entry.key === scene.key);
    next[i] = followOutput(output, scene, before);

    if (next[i] !== output) changed = true;
  }

  return { next, changed };
}

function useFollow(
  connected: boolean,
  { scenes, publisher }: Session,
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

    const { next, changed } = followScenes(old, scenes, outputs);

    if (resume && Object.keys(outputs).length) void commit(next, "resume");
    else if (changed) void commit(next, "automatic");
  }, [connected, publisher, outputs, saving, scenes, commit]);
}

function useCommit(session: Session, connected: boolean) {
  const { scenes, scope, publisher, notify, writable } = session;

  const [outputs, store] = useState<Outputs>(() => loadOutputs(session, session.publisher));
  const [failed, setFailed] = useState(0);

  const [saving, setSaving] = useState(false);
  const [catalog, setCatalog] = useState(scenes);

  if (catalog !== scenes) {
    setCatalog(scenes);
    store(loadOutputs(session, publisher));
  }

  const send = useCallback(
    async (next: Outputs, target: NonNullable<Session["publisher"]>, mode: SyncMode) => {
      for (const [i, entry] of scenes.entries()) {
        const value = next[i];
        if (mode === "resume" && value && value === outputs[i]) {
          await target.align(entry);
          continue;
        }

        if (i === blank || value === outputs[i]) continue;

        const key = outputKey(i, { scope, scenes });
        await target.sync(entry, value, outputs[i], mode);

        store((current) => {
          const copy = { ...current };

          if (value) copy[i] = value;
          else delete copy[i];

          return copy;
        });

        if (!(await write(key, value ?? null))) notify("OBS updated. Local changes not saved.");
      }
    },
    [outputs, notify, scenes, scope],
  );

  const commit = useCallback(
    async (next: Outputs, mode: SyncMode = "edit") => {
      if (!connected || !publisher || publisher.busy || !writable) return;

      publisher.busy = true;
      publisher.revision++;
      setSaving(true);

      try {
        const apply = () => send(next, publisher, mode);
        if (navigator.locks) await navigator.locks.request(`tinsl:${scope}`, apply);
        else await apply();
      } catch (error) {
        setFailed((n) => n + 1);

        const message = error instanceof Error ? error.message : "Unable to update OBS.";

        notify(message);
      } finally {
        publisher.busy = false;
        setSaving(false);
      }
    },
    [connected, publisher, send, notify, writable, scope],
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

  const drafts = useMemo(() => scenes.map((_, i) => snapshot(project, i)), [project, scenes]);
  const changes = useMemo(
    () =>
      drafts.flatMap((d, i) =>
        i !== blank && !sameProject(d, outputs[i]?.project ?? empty) ? [i] : [],
      ),
    [drafts, outputs],
  );

  const draft = scene === blank ? project : (drafts[scene] ?? empty);
  const visible = groups(draft.items).size;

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

export function useOutput(scene: number, project: Project, edited: string[], session: Session) {
  const state = useDraftOutput(scene, project, session);
  const { connected, saving, failed, changes, apply } = state;
  const { auto, enable, queued, retryOrStop } = useAutoApply({
    scenes: session.scenes,
    scope: session.scope,
    connected,
    writable: session.writable,
    saving,
    edited,
    changes,
    apply,
  });

  const syncing = connected && (saving || queued);
  useSyncWarning(syncing, session.pending);

  useEffect(() => {
    if (failed) retryOrStop();
  }, [failed, retryOrStop]);

  return { ...state, auto, enable, syncing };
}

export type State = ReturnType<typeof useOutput>;
