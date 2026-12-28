import { type DBSchema, type IDBPDatabase, type IDBPObjectStore, openDB } from "idb";
import { isRecord } from "../../../shared/index.js";
import { checkProjectFormat } from "../../../shared/scene/validation.js";
import { writeStore } from "../../../shared/write-store.js";

type Change = { key: string; value: unknown };

interface ProjectDB extends DBSchema {
  projects: { key: string; value: Change };
}

type Database = IDBPDatabase<ProjectDB>;
type Records = IDBPObjectStore<ProjectDB, ["projects"], "projects", "readwrite">;
type Projects = { db: Database; projects: Map<string, unknown> };

type Decision = Change | undefined;
export type Edit = (
  key: string,
  expected: unknown,
  stored: unknown,
) => Decision | Promise<Decision>;
export type RowEdit = (rows: ReadonlyMap<string, unknown>) => ReadonlyMap<string, unknown>;

export async function openProjects(): Promise<Projects> {
  const db = await openDB<ProjectDB>("tinsl-studio", 1, {
    upgrade(db) {
      db.createObjectStore("projects", { keyPath: "key" });
    },
  });

  try {
    const projects = await editRows(db);
    return { db, projects };
  } catch (error) {
    db.close();
    throw error;
  }
}

function put(records: Records, key: string, value: unknown) {
  return value === null ? records.delete(key) : records.put({ key, value });
}

export function checkReplacement(previous: unknown) {
  if (!isRecord(previous)) return;
  const { project } = isRecord(previous.document) ? previous.document : previous;
  checkProjectFormat(project);
}

export async function persist(db: Database, changes: ReadonlyMap<string, unknown>): Promise<void> {
  await writeStore(db, "projects", async (records) => {
    // Another tab may have written a newer format since the editor loaded.
    await Promise.all(
      Array.from(changes, async ([key, value]) => {
        if (/^(?:widget:|project-|dock-project-|output-)/.test(key))
          checkReplacement((await records.get(key))?.value);
        await put(records, key, value);
      }),
    );
  });
}

// Blob reads can outlive the current task. Keep the write transaction open
// until the comparison finishes so a different tab cannot replace the record.
async function waitForEdit(records: Records, key: string, pending: Promise<Decision>) {
  let done = false;
  function finish() {
    done = true;
  }

  pending.then(finish, finish);
  while (!done) await records.count(key);
  return pending;
}

// Compare against the last committed value inside the same write transaction.
export function editProject({ db, projects }: Projects, file: { key: string }, edit: Edit) {
  return writeStore(db, "projects", async (records) => {
    // A queued edit may have switched this editor to a conflict copy.
    let key: string;
    let stored: unknown;
    do {
      key = file.key;
      stored = (await records.get(key))?.value;
    } while (key !== file.key);

    const result = edit(key, projects.get(key), stored);
    const change = result instanceof Promise ? await waitForEdit(records, key, result) : result;
    if (!change) return;
    await put(records, change.key, change.value);
    return { ...change, stored };
  });
}

function rowsByKey(values: Change[]): Map<string, unknown> {
  const rows = new Map<string, unknown>();
  for (const row of values) {
    if (isRecord(row) && typeof row.key === "string") rows.set(row.key, row.value);
  }

  return rows;
}

export async function editRows(db: Database, range?: IDBKeyRange, edit?: RowEdit) {
  if (!edit) return rowsByKey(await db.getAll("projects", range));

  return writeStore(db, "projects", async (records) => {
    const rows = rowsByKey(await records.getAll(range));

    await Promise.all(
      Array.from(edit(rows), async ([key, value]) => {
        await put(records, key, value);
        if (value === null) rows.delete(key);
        else rows.set(key, value);
      }),
    );

    return rows;
  });
}
