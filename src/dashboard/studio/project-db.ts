import { isSceneProject } from "../../shared/scene-validation.js";
import { isRecord } from "../../shared/widget-schema.js";
import { migrateImages } from "../state/project-images.js";

const prefix = "tinsl-studio-";
const store = "projects";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("tinsl-studio", 1);

    request.onupgradeneeded = () => request.result.createObjectStore(store, { keyPath: "key" });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

function readProjects(db: IDBDatabase): Promise<Map<string, unknown>> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store);
    const request = tx.objectStore(store).getAll();

    tx.onabort = () => reject(tx.error);
    tx.oncomplete = () => {
      const projects = new Map<string, unknown>();

      for (const row of request.result) {
        if (isRecord(row) && typeof row.key === "string") projects.set(row.key, row.value);
      }

      resolve(projects);
    };
  });
}

export function persist(
  db: IDBDatabase,
  key: string,
  value: unknown,
  importing = false,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    const projects = tx.objectStore(store);

    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);

    if (value === null) projects.delete(key);
    else if (importing) projects.add({ key, value });
    else projects.put({ key, value });

    // A reload can close the page before IndexedDB schedules its automatic commit.
    tx.commit?.();
  });
}

function legacyKeys(): string[] {
  return Object.keys(localStorage)
    .filter((key) => key.startsWith(prefix))
    .map((key) => key.slice(prefix.length))
    .filter((key) => key === "canvas" || key.startsWith("project-") || key.startsWith("output-"));
}

async function importProject(db: IDBDatabase, key: string, raw: string) {
  let value: unknown;

  try {
    value = JSON.parse(raw);
  } catch {
    return;
  }

  if (!isRecord(value) || !isSceneProject(value.project)) return;

  await migrateImages(value.project);
  await persist(db, key, value, true);

  return value;
}

async function importProjects(db: IDBDatabase, projects: Map<string, unknown>) {
  for (const key of legacyKeys()) {
    const raw = localStorage.getItem(prefix + key);
    if (!raw || projects.has(key)) continue;

    if (raw !== "null") {
      const value = await importProject(db, key, raw);
      if (!value) continue;

      projects.set(key, value);
    }

    if (localStorage.getItem(prefix + key) === raw) localStorage.removeItem(prefix + key);
  }
}

export async function openProjects() {
  const db = await openDatabase();

  try {
    const projects = await readProjects(db);
    await importProjects(db, projects);

    return { db, projects };
  } catch (error) {
    db.close();
    throw error;
  }
}
