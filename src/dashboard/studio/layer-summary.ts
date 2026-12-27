import {
  hiddenSourceKey,
  isEmptyShape,
  isItemHidden,
  type Placement,
  type Project,
  type Source,
  sourceKey,
} from "../../shared/scene/scene.js";

export interface SceneSummary {
  count: number;
  emptyShapes: number;
  hasVisible: boolean;
  hidden: boolean;
}

export function sceneSummaries(project: Project, length: number): SceneSummary[] {
  const result = Array.from({ length }, (_, index) => ({
    count: 0,
    emptyShapes: 0,
    hasVisible: false,
    hidden: Boolean(project.hiddenScenes?.includes(index)),
  }));
  for (const item of project.items) {
    const scene = result[item.scene];
    if (!scene) continue;
    if (isEmptyShape(item)) scene.emptyShapes++;
    else {
      scene.count++;
      if (!scene.hasVisible) scene.hasVisible = !isItemHidden(item, project);
    }
  }

  return result;
}

export function sceneLabel(scene?: SceneSummary, empty = "No decorations"): string {
  if (!scene) return empty;
  const { count, emptyShapes } = scene;
  if (count) return count === 1 ? "1 decoration" : `${count} decorations`;
  if (!emptyShapes) return empty;
  return emptyShapes === 1 ? "1 empty shape" : `${emptyShapes} empty shapes`;
}

export function sourceSummaries(
  items: readonly Placement[],
  scene: number,
  project: Pick<Project, "hiddenSources">,
) {
  const groups = new Map<string, { items: Placement[]; count: number; suspended: number }>();
  for (const item of items) {
    const key = sourceKey(item.target);
    const group = groups.get(key) ?? { items: [], count: 0, suspended: 0 };
    group.items.push(item);
    if (!isEmptyShape(item)) {
      group.count++;
      if (item.suspended !== undefined) group.suspended++;
    }

    groups.set(key, group);
  }

  const hiddenSources = new Set(project.hiddenSources);
  return (source: Source) => {
    const group = groups.get(sourceKey(source));
    const count = group?.count ?? 0;
    const hidden = hiddenSources.has(hiddenSourceKey(scene, source));

    return {
      items: group?.items ?? [],
      count,
      hidden,
      toggleDisabled: !hidden && count > 0 && count === group?.suspended,
    };
  };
}
