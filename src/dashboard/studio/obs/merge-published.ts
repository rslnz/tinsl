import { batchesFor, batchKey } from "../../../shared/scene/output.js";
import {
  hiddenSourceKey,
  isEmptyShape,
  isItemHidden,
  type Project,
  projectMetadata,
  remapHidden,
  type Scene,
  type Style,
  stripSceneHidden,
} from "../../../shared/scene/scene.js";
import { mergeHidden, transferVisibility } from "../../../shared/scene/visibility.js";
import { empty, sceneSnapshots } from "../persistence/storage.js";
import type { SceneList } from "../scene-context.js";
import type { DocumentState } from "../use-history.js";

function sameSet<T>(a: readonly T[] | undefined, b: readonly T[] | undefined): boolean {
  if (a === b) return true;
  if (!a?.length && !b?.length) return true;
  if (!a?.length || !b?.length) return false;
  const first = new Set(a);
  const other = new Set(b);
  if (first.size !== other.size) return false;
  for (const value of first) if (!other.has(value)) return false;
  return true;
}

// OBS enumerates sources in stack order. Only order within the same source affects rendering.
export function sameProject(a: Project, b: Project): boolean {
  if (a === b) return true;
  if (!sameSet(a.hiddenScenes, b.hiddenScenes) || !sameSet(a.hiddenSources, b.hiddenSources))
    return false;
  if (
    a.items.length === b.items.length &&
    a.items.every((item, i) => item === b.items[i] && a.styles[item.style] === b.styles[item.style])
  )
    return true;

  const first = batchesFor(a);
  const other = batchesFor(b);
  if (first.size !== other.size) return false;

  for (const [key, batch] of first) {
    const match = other.get(key);
    if (!match || JSON.stringify(batch) !== JSON.stringify(match)) return false;
  }

  return true;
}

function preferredStyles(preferred: Project[]) {
  const selected: Project["styles"] = {};
  // Preserve the published style ID on the live scene so restoring a draft
  // doesn't itself appear as a new edit.
  for (const { items, styles } of preferred) {
    for (const item of items) {
      const style = styles[item.style];
      if (style && !item.missingScene) selected[item.style] ??= style;
    }
  }

  return selected;
}

// A style can have a local draft and a different published value under the
// same ID. Keep identical versions linked, but never overwrite a retained one.
export function combineProjects(parts: Project[], preferred = parts, owner?: Project): Project {
  const result: Project = {
    ...(owner && projectMetadata(owner)),
    items: [],
    styles: preferredStyles(preferred),
    ...mergeHidden(parts),
  };
  const copies = new Map<string, string>();

  function styleKey(id: string, style: Style) {
    const previous = result.styles[id];
    if (!previous || previous === style) return id;
    const value = JSON.stringify(style);
    if (JSON.stringify(previous) === value) return id;

    const version = JSON.stringify([id, value]);
    const key = copies.get(version) ?? crypto.randomUUID();
    copies.set(version, key);
    return key;
  }

  for (const { items, styles } of parts) {
    for (const item of items) {
      const style = styles[item.style];
      const key = style ? styleKey(item.style, style) : item.style;
      if (style) result.styles[key] = style;
      result.items.push(key === item.style ? item : { ...item, style: key });
    }
  }

  return result;
}

export function forScene(project: Project, scene: number): Project {
  const { hiddenScenes: _s, hiddenSources: _k, ...rest } = project;
  return {
    ...rest,
    items: project.items.map((p) => ({ ...p, scene })),
    ...remapHidden(project, () => scene),
  };
}

// A previously unreadable source can appear while another layer has a draft.
// Its absence from that draft was never a request to delete it.
export function unseenLayers(local: Project, next: Project, known: ReadonlySet<string>): Project {
  const ids = new Set(local.items.map((item) => item.id));
  const layers = batchesFor(local);
  const batches = [...batchesFor(next).values()].filter((batch) => {
    if (layers.has(batch.key)) return false;
    return !batch.items.some((item) => known.has(item.id) || ids.has(item.id));
  });
  const moves = batches.flatMap((batch) => batch.items.map((item) => ({ from: item, to: item })));
  return { styles: next.styles, ...transferVisibility(next, moves, { recoverInto: local }) };
}

function retainedItems(local: Project, old: Project, next: Project, complete: boolean) {
  const ids = new Set(next.items.map((item) => item.id));
  const batches = batchesFor(next);
  const before = batchesFor(old);
  return local.items.flatMap((item) => {
    if (ids.has(item.id)) return [];
    // Empty contours belong only to the editor, even on a published layer.
    if (isEmptyShape(item)) return [item];
    const key = batchKey(item);
    if (batches.has(key)) return [];

    return complete && !isItemHidden(item, local) && before.has(key)
      ? [{ ...item, hidden: true }]
      : [item];
  });
}

function collectRetainedHidden(
  local: Project,
  updated: Project,
  keep: Project["items"],
  index: number,
  keptHiddenScenes: Set<number>,
  keptHiddenSources: Set<string>,
) {
  // Keep local hide flags for unpublished hidden batches that OBS has no channel for.
  if (
    !updated.items.length &&
    local.hiddenScenes?.includes(index) &&
    keep.some((p) => !isEmptyShape(p))
  ) {
    keptHiddenScenes.add(index);
  }

  if (!local.hiddenSources?.length || !keep.length) return;
  const incomingSources = new Set(updated.items.map((item) => hiddenSourceKey(index, item.target)));
  for (const item of keep) {
    if (isEmptyShape(item)) continue;
    const sourceId = hiddenSourceKey(index, item.target);
    if (local.hiddenSources.includes(sourceId) && !incomingSources.has(sourceId))
      keptHiddenSources.add(sourceId);
  }
}

export function mergePublished(
  doc: DocumentState,
  previous: Pick<Scene, "key">[],
  published: Map<string, Project> | undefined,
  list: SceneList,
): DocumentState {
  if (!list.published || list.published === published) return doc;

  const incoming: Project[] = [];
  const retained = new Set(doc.project.items);
  const replaced = new Set<number>();
  const keptHiddenScenes = new Set<number>();
  const keptHiddenSources = new Set<string>();

  const locals = sceneSnapshots(doc.project, previous.length);
  previous.forEach((scene, index) => {
    const next = list.published?.get(scene.key);
    if (!next) return;

    const old = published?.get(scene.key) ?? empty;
    const local = locals[index] ?? empty;
    const updated = forScene(next, index);
    if (sameProject(local, updated)) return;
    if (!sameProject(local, forScene(old, index))) {
      const added = unseenLayers(local, updated, new Set(old.items.map((item) => item.id)));
      if (added.items.length) incoming.push(added);
      return;
    }

    replaced.add(index);
    const keep = retainedItems(local, old, next, !!list.complete?.has(scene.key));
    for (const item of local.items) retained.delete(item);
    for (const item of keep) retained.add(item);
    collectRetainedHidden(local, updated, keep, index, keptHiddenScenes, keptHiddenSources);
    incoming.push(updated);
  });

  if (!incoming.length) return doc;

  const rest: Project = {
    items: [...retained],
    styles: doc.project.styles,
    ...stripSceneHidden(doc.project, replaced, {
      scenes: keptHiddenScenes,
      sources: keptHiddenSources,
    }),
  };
  return { ...doc, project: combineProjects([rest, ...incoming], incoming, doc.project) };
}
