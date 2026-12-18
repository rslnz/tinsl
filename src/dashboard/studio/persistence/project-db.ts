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

type Projects = Awaited<ReturnType<typeof openProjects>>;
type Change = { key: string; value: unknown };
export type Edit = (key: string, expected: unknown, stored: unknown) => Change | undefined;

function transaction(db: IDBDatabase, start: (records: IDBObjectStore) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    try {
      start(tx.objectStore(store));
    } catch (error) {
      // Synchronous failures do not automatically roll back earlier requests.
      tx.abort();
      reject(error);
    }
  });
}

function put(records: IDBObjectStore, key: string, value: unknown) {
  if (value === null) records.delete(key);
  else records.put({ key, value });
}

export function persist(db: IDBDatabase, changes: ReadonlyMap<string, unknown>) {
  return transaction(db, (records) => {
    for (const [key, value] of changes) put(records, key, value);

    // A reload can close the page before IndexedDB schedules its automatic commit.
    records.transaction.commit?.();
  });
}

// Compare against the last committed value inside the same write transaction.
export async function editProject({ db, projects }: Projects, file: { key: string }, edit: Edit) {
  let change: Change | undefined;
  let stored: unknown;
  await transaction(db, (records) => {
    function compare(key: string) {
      const request = records.get(key);
      request.onsuccess = () => {
        // A queued edit may have switched this editor to a conflict copy.
        if (file.key !== key) return compare(file.key);
        stored = request.result?.value;
        change = edit(key, projects.get(key), stored);
        if (change) put(records, change.key, change.value);
        records.transaction.commit?.();
      };
    }

    compare(file.key);
  });

  return change && { ...change, stored };
}
