import { blank, type Project } from "../../../shared/scene/scene.js";
import { isSceneProject } from "../../../shared/scene/validation.js";
import { isRecord } from "../../../shared/widget/schema.js";
import { empty, read, snapshot, write } from "../persistence/storage.js";
import type { SceneList } from "../scene-context.js";
import type { DocumentState } from "../use-history.js";
import { mergePublished, sameProject } from "./merge-published.js";
import type { StudioOutput } from "./output.js";
import { reconcileDocument } from "./reconcile.js";
import type { Output } from "./use-output.js";

type Draft = DocumentState & { keys: string[]; clean?: string[] };

function isDraft(value: unknown): value is Draft {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    Number.isSafeInteger(value.scene) &&
    Array.isArray(value.keys) &&
    value.keys.every((key) => typeof key === "string") &&
    (value.clean === undefined ||
      (Array.isArray(value.clean) && value.clean.every((key) => typeof key === "string"))) &&
    isSceneProject(value.project)
  );
}

export function loadDocument(key: string, initial: DocumentState, list: SceneList): DocumentState {
  const saved = read(key);
  if (!isDraft(saved)) {
    const project: Project = { items: [], styles: {} };

    list.scenes.forEach((entry, index) => {
      const output = list.published?.get(entry.key);
      if (!output) return;

      project.items.push(...remap(output, index).items);
      project.styles = { ...project.styles, ...output.styles };
    });

    return reconcileDocument({ ...initial, project }, list.scenes, list);
  }

  return resumeDraft(saved, list);
}

function wasPublished(saved: Draft, list: SceneList, key: string, index: number, local: Project) {
  if (index >= saved.keys.length)
    return !saved.project.items.some((item) => item.missingScene === key);
  if (saved.clean) return saved.clean.includes(key);

  // Older drafts can only be compared with the last local publication.
  const scene = list.scenes.findIndex((entry) => entry.key === key);
  const prior = read(outputKey(scene, list));
  return (
    isRecord(prior) &&
    isSceneProject(prior.project) &&
    sameProject(local, remap(prior.project, index))
  );
}

// A closed editor misses publication events. Only refresh scenes known to have
// matched OBS when saved, including the case of an unapplied local deletion.
export function resumeDraft(saved: Draft, list: SceneList): DocumentState {
  const keys = [...new Set([...saved.keys, ...list.scenes.map((scene) => scene.key)])];
  const previous = new Map<string, Project>();
  const published = new Map<string, Project>();

  keys.forEach((key, index) => {
    const next = list.published?.get(key);
    if (!next) return;

    const local = snapshot(saved.project, index);
    if (!wasPublished(saved, list, key, index, local)) return;

    previous.set(key, local);
    published.set(key, next);
  });

  const merged = mergePublished(
    saved,
    keys.map((key) => ({ key })),
    previous,
    { ...list, published },
  );
  return reconcileDocument(merged, keys, list);
}

export function saveDocument(
  key: string,
  doc: DocumentState,
  scenes: SceneList["scenes"],
  outputs: Readonly<Record<number, Output>>,
) {
  const keys = scenes.map((scene) => scene.key);
  const clean = keys.filter((_, i) =>
    sameProject(snapshot(doc.project, i), outputs[i]?.project ?? empty),
  );
  return write(key, { ...doc, keys, clean } satisfies Draft);
}

export function outputKey(scene: number, { scope, scenes }: Pick<SceneList, "scope" | "scenes">) {
  return `output-${JSON.stringify([scope, scenes[scene]?.key])}`;
}

function remap(project: Project, scene: number): Project {
  return { ...project, items: project.items.map((p) => ({ ...p, scene })) };
}

export function loadOutputs(list: SceneList, publisher?: StudioOutput) {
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

    const restored = publisher.restored(entry, { project: saved.project, hidden: saved.hidden });

    if (restored) outputs[scene] = { ...restored, project: remap(restored.project, scene) };
  });

  return outputs;
}

export function discardChanges(
  draft: Project,
  outputs: Readonly<Record<number, Output>>,
  changes: number[],
): Project {
  const changed = new Set(changes);
  const items = draft.items.filter((item) => !changed.has(item.scene));
  const styles: Project["styles"] = {};

  for (const item of items) {
    const style = draft.styles[item.style];
    if (style) styles[item.style] = style;
  }

  for (const index of changes) {
    const published = outputs[index]?.project;
    if (!published) continue;

    items.push(...published.items);
    for (const item of published.items) {
      const style = published.styles[item.style];
      if (style) styles[item.style] = style;
    }
  }

  return { items, styles };
}
