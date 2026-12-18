import { batchesFor } from "../../../shared/scene/output.js";
import { isEmptyShape, type Project, type Scene } from "../../../shared/scene/scene.js";
import { sameProject } from "../obs/merge-published.js";
import type { Outputs } from "../obs/use-output.js";
import type { Contents } from "./backup.js";
import { mergeScenes, type SceneChoice, subset } from "./project-transfer.js";
import { empty, snapshot } from "./storage.js";

export function hasDraft(project: Project, index: number, outputs: Outputs): boolean {
  const local = snapshot(project, index);
  return local.items.some(isEmptyShape) || !sameProject(local, outputs[index]?.project ?? empty);
}

export type DraftPolicy = "skip" | "apply" | "discard";

export function selectImport(
  data: Contents,
  mappings: SceneChoice[],
  dirty: Set<string>,
  policy: DraftPolicy,
  dock: boolean,
) {
  const indices = new Set<number>();
  const choices = mappings.filter((choice, index) => {
    if (policy === "skip" && dirty.has(choice.key)) return false;
    indices.add(index);
    return true;
  });
  const widgets = dock ? new Set<number>() : new Set(data.widgets?.keys());
  return { selected: subset(data, indices, widgets), choices, policy };
}

function destinations(
  local: Project,
  scenes: Scene[],
  outputs: Outputs,
  choices: SceneChoice[],
  policy: DraftPolicy,
) {
  const targets = new Set<number>();
  const discard = new Set<number>();
  for (const choice of choices) {
    const index = scenes.findIndex((scene) => scene.key === choice.key);
    if (index < 0 || targets.has(index))
      throw Error("Choose a different destination for each scene.");
    targets.add(index);
    if (!hasDraft(local, index, outputs)) continue;
    if (policy === "skip") throw Error("Drafts changed. Review the import.");
    if (policy === "discard") discard.add(index);
  }

  return { targets, discard };
}

function restorePublished(local: Project, outputs: Outputs, discard: Set<number>): Project {
  if (!discard.size) return local;

  const items = local.items.filter((item) => !discard.has(item.scene));
  const styles = { ...local.styles };
  const used = new Set(items.map((item) => item.style));
  const copies = new Map<string, string>();

  function styleKey(id: string, style: Project["styles"][string]) {
    // A linked style can have different published and draft values. Split only
    // the divergent versions so restoring one scene cannot edit another.
    const value = JSON.stringify(style);
    let key = id;
    if (used.has(id) && JSON.stringify(styles[id]) !== value) {
      const version = JSON.stringify([id, value]);
      key = copies.get(version) ?? crypto.randomUUID();
      copies.set(version, key);
    }

    used.add(key);
    styles[key] = style;
    return key;
  }

  for (const index of discard) {
    const saved = outputs[index]?.project;
    if (!saved) continue;

    for (const item of saved.items) {
      const id = item.style;
      const style = saved.styles[id];
      if (!style) continue;

      const key = styleKey(id, style);
      items.push(key === id ? item : { ...item, style: key });
    }
  }

  return { items, styles };
}

export function planScenes(
  local: Project,
  scenes: Scene[],
  outputs: Outputs,
  incoming: Project,
  choices: SceneChoice[],
  policy: DraftPolicy,
) {
  const { targets, discard } = destinations(local, scenes, outputs, choices, policy);
  const base = restorePublished(local, outputs, discard);
  const project = mergeScenes(base, scenes, incoming, choices);
  const next = { ...outputs };
  const pending = new Set<number>();
  for (const i of targets) {
    const live = snapshot(project, i);
    const before = outputs[i];
    if (!batchesFor(live).size) delete next[i];
    else next[i] = { ...before, project: live, hidden: before?.hidden ?? false };
    if (next[i] !== before) pending.add(i);
  }

  return { project, next, pending };
}
