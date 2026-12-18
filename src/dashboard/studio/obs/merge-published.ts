import { batchesFor, batchKey } from "../../../shared/scene/output.js";
import { isEmptyShape, type Project, type Scene } from "../../../shared/scene/scene.js";
import { empty, snapshot } from "../persistence/storage.js";
import type { SceneList } from "../scene-context.js";
import type { DocumentState } from "../use-history.js";

// OBS enumerates sources in stack order. Only order within the same source affects rendering.
export function sameProject(a: Project, b: Project): boolean {
  if (a === b) return true;

  const first = batchesFor(a);
  const other = batchesFor(b);
  if (first.size !== other.size) return false;

  for (const [key, batch] of first) {
    const match = other.get(key);
    if (!match || JSON.stringify(batch) !== JSON.stringify(match)) return false;
  }

  return true;
}

function removedBatches(old: Project, next: Project): Set<string> {
  const present = batchesFor(next);
  const removed = new Set<string>();

  for (const key of batchesFor(old).keys()) {
    if (!present.has(key)) removed.add(key);
  }

  return removed;
}

export function mergePublished(
  doc: DocumentState,
  previous: Pick<Scene, "key">[],
  published: Map<string, Project> | undefined,
  list: SceneList,
): DocumentState {
  if (!list.published || list.published === published) return doc;

  let { items, styles } = doc.project;

  previous.forEach((scene, index) => {
    const next = list.published?.get(scene.key);
    if (!next) return;

    const old = published?.get(scene.key) ?? empty;

    const local = snapshot(doc.project, index);
    const base = { ...old, items: old.items.map((p) => ({ ...p, scene: index })) };

    if (!sameProject(local, base)) return;

    if (list.complete?.has(scene.key)) {
      const gone = removedBatches(old, next);
      if (gone.size) {
        items = items.map((item) =>
          item.scene === index && !item.hidden && !isEmptyShape(item) && gone.has(batchKey(item))
            ? { ...item, hidden: true }
            : item,
        );
      }
    }

    const incoming = next.items.map((item) => ({ ...item, scene: index }));
    const ids = new Set(incoming.map((item) => item.id));
    // Each archive replaces one complete batch. Other archives may be unavailable.
    const batches = new Set(incoming.map(batchKey));
    const retained = items.filter(
      (item) => item.scene !== index || (!ids.has(item.id) && !batches.has(batchKey(item))),
    );
    items = [...retained, ...incoming];
    styles = { ...styles, ...next.styles };
  });

  return { ...doc, project: { items, styles } };
}
