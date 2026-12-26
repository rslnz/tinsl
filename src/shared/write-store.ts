import type { DBSchema, IDBPDatabase, IDBPObjectStore, StoreNames } from "idb";

// Waiting for anything besides the store’s own requests can let IndexedDB commit early.
export async function writeStore<Schema extends DBSchema, Name extends StoreNames<Schema>, T>(
  db: IDBPDatabase<Schema>,
  name: Name,
  edit: (store: IDBPObjectStore<Schema, [Name], Name, "readwrite">) => Promise<T>,
): Promise<T> {
  const tx = db.transaction(name, "readwrite");
  try {
    const result = await edit(tx.store);
    await tx.done;
    return result;
  } catch (error) {
    // Validation and structured cloning can throw without aborting earlier writes.
    try {
      tx.abort();
    } catch {
      // IndexedDB may have already aborted the transaction on a request error.
    }

    await tx.done.catch(() => undefined);
    throw error;
  }
}
