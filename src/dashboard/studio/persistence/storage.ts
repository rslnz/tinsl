import type { Placement, Project } from "../../../shared/scene/scene.js";
import {
  type Edit,
  editProject,
  editRows,
  openProjects,
  persist,
  type RowEdit,
} from "./project-db.js";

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
      const reset = () => {
        if (storage?.db === result.db) {
          storage = undefined;
          loading = undefined;
        }
      };

      result.db.onclose = reset;
      result.db.onversionchange = () => {
        result.db.close();
        reset();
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
  if (storage) return storage;
  await prepareStorage();
  if (!storage) throw Error("Project storage is unavailable.");
  return storage;
}

export async function write(key: string, value: unknown): Promise<boolean> {
  try {
    const store = await openStorage();
    await persist(store.db, new Map([[key, value]]));
    cache(store, key, value);
    unsaved.delete(key);
    return true;
  } catch {
    unsaved.add(key);
    return false;
  }
}

function addItem(target: Project, item: Placement, styles: Project["styles"]) {
  target.items.push(item);
  const style = styles[item.style];
  if (style) target.styles[item.style] = style;
}

export function sceneSnapshots(project: Project, count: number): Project[] {
  const result = Array.from({ length: count }, (): Project => ({ items: [], styles: {} }));
  for (const item of project.items) {
    const scene = result[item.scene];
    if (scene) addItem(scene, item, project.styles);
  }

  for (let i = 0; i < count; i++) {
    const snapshot = result[i];
    if (!snapshot) continue;
    if (project.hiddenScenes?.includes(i)) snapshot.hiddenScenes = [i];
    const prefix = `${i}:`;
    const hiddenSources = project.hiddenSources?.filter((k) => k.startsWith(prefix));
    if (hiddenSources?.length) snapshot.hiddenSources = hiddenSources;
  }

  return result;
}

export async function commitImport(changes: ReadonlyMap<string, unknown>): Promise<void> {
  const store = await openStorage();
  await persist(store.db, changes);
  for (const [key, value] of changes) {
    cache(store, key, value);
    unsaved.delete(key);
  }
}

export async function updateStored(file: { key: string }, edit: Edit) {
  try {
    const store = await openStorage();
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

export async function updateRange(first: string, last: string, edit?: RowEdit) {
  const store = await openStorage();
  const range = IDBKeyRange.bound(first, last);
  const rows = await editRows(store.db, range, edit);

  if (first === last && !rows.size) store.projects.delete(first);
  if (first !== last)
    for (const key of store.projects.keys())
      if (range.includes(key) && !rows.has(key)) store.projects.delete(key);

  for (const [key, value] of rows) store.projects.set(key, value);
}
