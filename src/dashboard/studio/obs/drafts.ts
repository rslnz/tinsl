import { versioned } from "../../../shared/decoration-format.js";
import { isRecord } from "../../../shared/index.js";
import { migrateProject } from "../../../shared/scene/migration.js";
import {
  blank,
  isEmptyShape,
  type Project,
  stripSceneHidden,
} from "../../../shared/scene/scene.js";
import { isSceneProject } from "../../../shared/scene/validation.js";
import { empty, read, sceneSnapshots } from "../persistence/storage.js";
import type { SceneList } from "../scene-context.js";
import type { DocumentState } from "../use-history.js";
import {
  combineProjects,
  forScene,
  mergePublished,
  sameProject,
  unseenLayers,
} from "./merge-published.js";
import type { StudioOutput } from "./output.js";
import { reconcileDocument } from "./reconcile.js";
import type { Output } from "./use-output.js";

type Draft = DocumentState & { keys: string[]; clean: string[]; removed: string[] };

function isDraft(value: unknown): value is Draft {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    Number.isSafeInteger(value.scene) &&
    Array.isArray(value.keys) &&
    value.keys.every((key) => typeof key === "string") &&
    Array.isArray(value.clean) &&
    value.clean.every((key) => typeof key === "string") &&
    Array.isArray(value.removed) &&
    value.removed.every((id) => typeof id === "string") &&
    isSceneProject(value.project)
  );
}

// Autosave and import must never reuse a key whose document we couldn't read.
export function writableDraftKey(key: string, lookup: (key: string) => unknown = read): string {
  let candidate = key;
  let saved = lookup(candidate);
  for (let i = 1; saved !== undefined && !isDraft(saved); i++) {
    candidate = `${key}:${i}`;
    saved = lookup(candidate);
  }

  return candidate;
}

export function loadDocument(key: string, initial: DocumentState, list: SceneList): DocumentState {
  const saved = read(key);
  if (!isDraft(saved)) {
    const parts: Project[] = [];

    list.scenes.forEach((entry, index) => {
      const output = list.published?.get(entry.key);
      if (!output) return;

      parts.push(forScene(output, index));
    });

    const project = versioned(combineProjects(parts));
    return reconcileDocument({ ...initial, project }, list.scenes, list);
  }

  return resumeDraft(saved, list);
}

function wasPublished(saved: Draft, key: string, index: number) {
  if (index >= saved.keys.length)
    return !saved.project.items.some((item) => item.missingScene === key);
  return saved.clean.includes(key);
}

// A closed editor misses publication events. Only refresh scenes known to have
// matched OBS when saved, including the case of an unapplied local deletion.
export function resumeDraft(draft: Draft, list: SceneList): DocumentState {
  const saved = { ...draft, project: migrateProject(draft.project) };
  const keys = [...new Set([...saved.keys, ...list.scenes.map((scene) => scene.key)])];
  const previous = new Map<string, Project>();
  const additions: Project[] = [];
  const removed = new Set(saved.removed);
  const published = new Map<string, Project>();

  const scenes = sceneSnapshots(saved.project, keys.length);
  keys.forEach((key, index) => {
    const next = list.published?.get(key);
    if (!next) return;

    const local = scenes[index] ?? empty;
    if (!wasPublished(saved, key, index)) {
      if (index < saved.keys.length) {
        const added = unseenLayers(local, forScene(next, index), removed);
        if (added.items.length) additions.push(added);
      }

      return;
    }

    previous.set(key, local);
    published.set(key, next);
  });

  const { keys: _keys, clean: _clean, removed: _removed, layout: _layout, ...doc } = saved;
  const merged = mergePublished(
    doc,
    keys.map((key) => ({ key })),
    previous,
    { ...list, published },
  );

  const project = additions.length
    ? combineProjects([...additions, merged.project], undefined, merged.project)
    : merged.project;

  return reconcileDocument({ ...merged, project }, keys, list);
}

export function savedDraft(
  doc: DocumentState,
  scenes: SceneList["scenes"],
  outputs: Readonly<Record<number, Output>>,
) {
  const keys = scenes.map((scene) => scene.key);
  const drafts = sceneSnapshots(doc.project, scenes.length);
  const clean = keys.filter((_, i) =>
    sameProject(drafts[i] ?? empty, outputs[i]?.project ?? empty),
  );
  const ids = new Set(doc.project.items.map((item) => item.id));
  const removed = Object.values(outputs).flatMap(({ project }) =>
    project.items.filter((item) => !ids.has(item.id)).map((item) => item.id),
  );
  return { ...doc, project: versioned(doc.project), keys, clean, removed } satisfies Draft;
}

export function outputKey(scene: number, { scope, scenes }: Pick<SceneList, "scope" | "scenes">) {
  return `output-${JSON.stringify([scope, scenes[scene]?.key])}`;
}

export function loadOutputs(
  list: Pick<SceneList, "scenes" | "scope" | "published">,
  publisher?: Pick<StudioOutput, "restored">,
) {
  const outputs: Record<number, Output> = {};

  list.scenes.forEach((entry, scene) => {
    if (scene === blank) return;

    const restoredProject = list.published?.get(entry.key);
    const saved = restoredProject
      ? { project: restoredProject, hidden: false }
      : read(outputKey(scene, list));

    if (
      !publisher ||
      !isRecord(saved) ||
      typeof saved.hidden !== "boolean" ||
      !isSceneProject(saved.project)
    )
      return;

    const restored = publisher.restored(entry, {
      project: migrateProject(saved.project),
      hidden: saved.hidden,
    });

    if (restored) outputs[scene] = { ...restored, project: forScene(restored.project, scene) };
  });

  return outputs;
}

export function discardChanges(
  draft: Project,
  outputs: Readonly<Record<number, Output>>,
  changes: number[],
): Project {
  const changed = new Set(changes);
  const restored = changes.flatMap((index) => outputs[index]?.project ?? []);

  const ids = new Set(restored.flatMap((part) => part.items.map((item) => item.id)));
  const items = draft.items.filter(
    (item) => !changed.has(item.scene) || (isEmptyShape(item) && !ids.has(item.id)),
  );

  return combineProjects(
    [{ items, styles: draft.styles, ...stripSceneHidden(draft, changed) }, ...restored],
    undefined,
    draft,
  );
}
