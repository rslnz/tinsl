import { versioned } from "../shared/decoration-format.js";
import { isLiveWidgetSnapshot, type LiveWidgetSnapshot } from "../shared/index.js";

const DB_NAME = "tinsl-live-widgets";

function openStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("widgets");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore, fail: (err: unknown) => void) => () => T,
): Promise<T> {
  const db = await openStore();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction("widgets", mode);
      const readResult = run(tx.objectStore("widgets"), reject);
      tx.oncomplete = () => resolve(readResult());
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export function loadLiveWidget(id: string): Promise<LiveWidgetSnapshot | null> {
  return withStore("readonly", (store, fail) => {
    const request = store.get(id);
    request.onerror = () => fail(request.error);
    return () => {
      const value: unknown = request.result;
      return isLiveWidgetSnapshot(value) && value.id === id ? value : null;
    };
  });
}

export function saveLiveWidget(snapshot: LiveWidgetSnapshot): Promise<void> {
  return withStore("readwrite", (store, fail) => {
    const request = store.get(snapshot.id);
    request.onerror = () => fail(request.error);
    request.onsuccess = () => {
      const previous: unknown = request.result;
      if (
        previous !== undefined &&
        (!isLiveWidgetSnapshot(previous) ||
          previous.id !== snapshot.id ||
          previous.revision >= snapshot.revision)
      )
        return;

      store.put({ ...snapshot, widget: versioned(snapshot.widget) }, snapshot.id);
    };

    return () => undefined;
  });
}
