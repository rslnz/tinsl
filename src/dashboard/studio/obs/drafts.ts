import { blank, type Project } from "../../../shared/scene/scene.js";
import { isSceneProject } from "../../../shared/scene/validation.js";
import { isRecord } from "../../../shared/widget/schema.js";
import { read, write } from "../persistence/storage.js";
import type { SceneList } from "../scene-context.js";
import type { DocumentState } from "../use-history.js";
import type { StudioOutput } from "./output.js";
import { reconcileDocument } from "./reconcile.js";
import type { Output } from "./use-output.js";

function isDraft(value: unknown): value is DocumentState & { keys: string[] } {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    Number.isSafeInteger(value.scene) &&
    Array.isArray(value.keys) &&
    value.keys.every((key) => typeof key === "string") &&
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

  return reconcileDocument(saved, saved.keys, list);
}

export function saveDocument(key: string, doc: DocumentState, scenes: SceneList["scenes"]) {
  return write(key, { ...doc, keys: scenes.map((s) => s.key) });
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
