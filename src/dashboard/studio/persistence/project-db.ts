import { isRecord } from "../../../shared/widget/schema.js";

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

export function persist(db: IDBDatabase, changes: ReadonlyMap<string, unknown>): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    const projects = tx.objectStore(store);

    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);

    try {
      for (const [key, value] of changes) {
        if (value === null) projects.delete(key);
        else projects.put({ key, value });
      }
    } catch (error) {
      // Synchronous failures do not automatically roll back earlier requests.
      tx.abort();
      reject(error);
      return;
    }

    // A reload can close the page before IndexedDB schedules its automatic commit.
    tx.commit?.();
  });
}

export async function openProjects() {
  const db = await openDatabase();

  try {
    const projects = await readProjects(db);
    return { db, projects };
  } catch (error) {
    db.close();
    throw error;
  }
}
