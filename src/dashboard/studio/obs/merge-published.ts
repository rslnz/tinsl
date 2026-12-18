import { batchesFor, batchKey } from "../../../shared/scene/output.js";
import { isEmptyShape, type Project, type Scene, type Style } from "../../../shared/scene/scene.js";
import { empty, sceneSnapshots } from "../persistence/storage.js";
import type { SceneList } from "../scene-context.js";
import type { DocumentState } from "../use-history.js";

// OBS enumerates sources in stack order. Only order within the same source affects rendering.
export function sameProject(a: Project, b: Project): boolean {
  if (a === b) return true;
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
export function combineProjects(parts: Project[], preferred = parts): Project {
  const result: Project = { items: [], styles: preferredStyles(preferred) };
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
  return { ...project, items: project.items.map((p) => ({ ...p, scene })) };
}

// A previously unreadable source can appear while another layer has a draft.
// Its absence from that draft was never a request to delete it.
export function unseenLayers(local: Project, next: Project, known: ReadonlySet<string>): Project {
  const ids = new Set(local.items.map((item) => item.id));
  const layers = batchesFor(local);
  const items = [...batchesFor(next).values()].flatMap((batch) => {
    if (layers.has(batch.key)) return [];
    if (batch.items.some((item) => known.has(item.id) || ids.has(item.id))) return [];
    return batch.items;
  });

  return { items, styles: next.styles };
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

    return complete && !item.hidden && before.has(key) ? [{ ...item, hidden: true }] : [item];
  });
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

    const keep = retainedItems(local, old, next, !!list.complete?.has(scene.key));
    for (const item of local.items) retained.delete(item);
    for (const item of keep) retained.add(item);
    incoming.push(updated);
  });

  if (!incoming.length) return doc;

  const rest = { items: [...retained], styles: doc.project.styles };
  return { ...doc, project: combineProjects([rest, ...incoming], incoming) };
}
