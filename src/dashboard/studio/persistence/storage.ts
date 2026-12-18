import type { Project } from "../../../shared/scene/scene.js";
import { openProjects, persist } from "./project-db.js";

export const empty: Project = { items: [], styles: {} };

type Storage = Awaited<ReturnType<typeof openProjects>>;

let storage: Storage | undefined = import.meta.hot?.data.storage;
let loading: Promise<void> | undefined = import.meta.hot?.data.loading;
const unsaved = new Set<string>();

import.meta.hot?.dispose((data) => {
  data.storage = storage;
  data.loading = loading;
});

export function prepareStorage(): Promise<void> {
  loading ??= openProjects()
    .then((result) => {
      result.db.onclose = () => {
        if (storage?.db === result.db) {
          storage = undefined;
          loading = undefined;
        }
      };

      result.db.onversionchange = () => {
        result.db.close();
      };

      storage = result;
    })
    .catch((error: unknown) => {
      loading = undefined;
      throw error;
    });

  return loading;
}

export function storedKeys(prefix: string): string[] {
  return Array.from(storage?.projects.keys() ?? []).filter((key) => key.startsWith(prefix));
}

export function read(key: string): unknown {
  return storage?.projects.get(key);
}

export function hasUnsavedChanges(key: string): boolean {
  return unsaved.has(key);
}

export async function write(key: string, value: unknown): Promise<boolean> {
  if (!storage) {
    try {
      await prepareStorage();
    } catch {
      unsaved.add(key);
      return false;
    }
  }

  if (!storage) return false;

  const { db, projects } = storage;
  if (value === null) projects.delete(key);
  else projects.set(key, value);

  try {
    await persist(db, new Map([[key, value]]));
    unsaved.delete(key);
    return true;
  } catch {
    unsaved.add(key);
    return false;
  }
}

export function snapshot(project: Project, scene: number): Project {
  const items = project.items.filter((p) => p.scene === scene);
  const styles: Project["styles"] = {};

  for (const item of items) {
    const style = project.styles[item.style];

    if (style) styles[item.style] = style;
  }

  return { items, styles };
}

export async function commitImport(changes: ReadonlyMap<string, unknown>): Promise<void> {
  if (!storage) await prepareStorage();
  if (!storage) throw Error("Project storage is unavailable.");

  const { db, projects } = storage;
  await persist(db, changes);

  for (const [key, value] of changes) {
    if (value === null) projects.delete(key);
    else projects.set(key, value);
    unsaved.delete(key);
  }
}
