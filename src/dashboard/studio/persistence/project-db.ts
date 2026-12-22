import { checkProjectFormat } from "../../../shared/scene/decoration-data.js";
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

function transaction(
  db: IDBDatabase,
  start: (records: IDBObjectStore) => void,
  mode: IDBTransactionMode = "readwrite",
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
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

export function checkReplacement(previous: unknown) {
  if (!isRecord(previous)) return;
  const { project } = isRecord(previous.document) ? previous.document : previous;
  checkProjectFormat(project);
}

export async function persist(db: IDBDatabase, changes: ReadonlyMap<string, unknown>) {
  let failure: unknown;
  try {
    await transaction(db, (records) => {
      // Another tab may have written a newer format since the editor loaded.
      let pending = 0;
      for (const [key, value] of changes) {
        if (!/^(?:widget:|project-|dock-project-|output-)/.test(key)) {
          put(records, key, value);
          continue;
        }

        pending++;
        const request = records.get(key);
        request.onsuccess = () => {
          const previous: unknown = request.result?.value;
          try {
            checkReplacement(previous);
            put(records, key, value);
            if (--pending === 0) records.transaction.commit?.();
          } catch (error) {
            failure ??= error;
            records.transaction.abort();
          }
        };
      }

      if (!pending) records.transaction.commit?.();
    });
  } catch (error) {
    throw failure ?? error;
  }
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

export type RowEdit = (rows: ReadonlyMap<string, unknown>) => ReadonlyMap<string, unknown>;

function applyChanges(records: IDBObjectStore, rows: Map<string, unknown>, edit: RowEdit) {
  for (const [key, value] of edit(rows)) {
    put(records, key, value);
    if (value === null) rows.delete(key);
    else rows.set(key, value);
  }
}

export async function editRows(db: IDBDatabase, range: IDBKeyRange, edit?: RowEdit) {
  const rows = new Map<string, unknown>();
  let failure: unknown;
  try {
    await transaction(
      db,
      (records) => {
        const request = records.getAll(range);
        request.onsuccess = () => {
          try {
            for (const { key, value } of request.result) rows.set(key, value);
            if (edit) {
              applyChanges(records, rows, edit);
              records.transaction.commit?.();
            }
          } catch (error) {
            failure = error;
            records.transaction.abort();
          }
        };
      },
      edit ? "readwrite" : "readonly",
    );
  } catch (error) {
    throw failure ?? error;
  }

  return rows;
}
