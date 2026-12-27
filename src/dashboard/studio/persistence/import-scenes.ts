import type { Video } from "../../../shared/geometry/obs-geometry.js";
import {
  type Project,
  projectMetadata,
  type Scene,
  stripSceneHidden,
} from "../../../shared/scene/scene.js";
import type { Contents } from "./backup.js";
import { mergeScenes, type SceneChoice, subset } from "./project-transfer.js";

export type ImportMode = "replace" | "add";

export function selectImport(data: Contents, mappings: SceneChoice[]) {
  const indices = new Set<number>();
  const choices: SceneChoice[] = [];

  mappings.forEach((choice, index) => {
    if (!choice.key) return;
    indices.add(index);
    choices.push(choice);
  });

  return { selected: subset(data, indices, new Set()), choices };
}

function targetIndices(scenes: Scene[], choices: SceneChoice[]) {
  const targets = new Set<number>();
  for (const choice of choices) {
    const index = scenes.findIndex((scene) => scene.key === choice.key);
    if (index < 0 || targets.has(index))
      throw Error("Choose a different destination for each scene.");
    targets.add(index);
  }

  return targets;
}

function stripTargets(project: Project, targets: ReadonlySet<number>): Project {
  return {
    ...projectMetadata(project),
    items: project.items.filter((item) => !targets.has(item.scene)),
    styles: project.styles,
    ...stripSceneHidden(project, targets),
  };
}

export function applyImportedScenes(
  local: Project,
  scenes: Scene[],
  incoming: Project,
  choices: SceneChoice[],
  mode: ImportMode,
  video?: Video,
): Project {
  const targets = targetIndices(scenes, choices);
  const base = mode === "replace" ? stripTargets(local, targets) : local;
  return mergeScenes(base, scenes, incoming, choices, video, mode === "replace");
}
