import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { batchesFor } from "../../../shared/scene/output.js";
import type { Project, Scene } from "../../../shared/scene/scene.js";
import { discardChanges } from "../obs/drafts.js";
import { sameProject } from "../obs/merge-published.js";
import type { Outputs } from "../obs/use-output.js";
import type { Contents } from "./backup.js";
import { mergeScenes, type SceneChoice, subset } from "./project-transfer.js";
import { empty, snapshot } from "./storage.js";

export function hasDraft(project: Project, index: number, outputs: Outputs): boolean {
  const local = snapshot(project, index);
  return !sameProject(local, outputs[index]?.project ?? empty);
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

export function planScenes(
  local: Project,
  scenes: Scene[],
  outputs: Outputs,
  incoming: Project,
  choices: SceneChoice[],
  policy: DraftPolicy,
  video?: Video,
) {
  const { targets, discard } = destinations(local, scenes, outputs, choices, policy);
  const base = discard.size ? discardChanges(local, outputs, [...discard]) : local;
  const project = mergeScenes(base, scenes, incoming, choices, video);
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
