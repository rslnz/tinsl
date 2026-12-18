import type { Project } from "../../../shared/scene/scene.js";
import { type Edit, editProject, openProjects, persist } from "./project-db.js";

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

function cache({ projects }: Storage, key: string, value: unknown) {
  if (value === null) projects.delete(key);
  else projects.set(key, value);
}

async function openStorage() {
  await prepareStorage();
  if (!storage) throw Error("Project storage is unavailable.");
  return storage;
}

export async function write(key: string, value: unknown): Promise<boolean> {
  try {
    const store = storage ?? (await openStorage());
    cache(store, key, value);
    await persist(store.db, new Map([[key, value]]));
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
  const store = storage ?? (await openStorage());
  await persist(store.db, changes);
  for (const [key, value] of changes) {
    cache(store, key, value);
    unsaved.delete(key);
  }
}

export async function updateStored(file: { key: string }, edit: Edit) {
  try {
    const store = storage ?? (await openStorage());
    const change = await editProject(store, file, edit);
    if (change) {
      if (change.key !== file.key) cache(store, file.key, change.stored ?? null);
      cache(store, change.key, change.value);
      unsaved.delete(change.key);
    }

    return change;
  } catch (error) {
    unsaved.add(file.key);
    throw error;
  }
}
