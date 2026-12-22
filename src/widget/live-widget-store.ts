import { supportsDecorations, versioned } from "../shared/decoration-format.js";
import { isLiveWidgetSnapshot, isRecord, type LiveWidgetSnapshot } from "../shared/index.js";

const DB_NAME = "tinsl-live-widgets";

function openStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("widgets");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadLiveWidget(id: string): Promise<LiveWidgetSnapshot | null> {
  const db = await openStore();
  try {
    return await new Promise<LiveWidgetSnapshot | null>((resolve, reject) => {
      const tx = db.transaction("widgets", "readonly");
      const request = tx.objectStore("widgets").get(id);
      tx.oncomplete = () => {
        const value: unknown = request.result;
        resolve(isLiveWidgetSnapshot(value) && value.id === id ? value : null);
      };

      request.onerror = () => reject(request.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function saveLiveWidget(snapshot: LiveWidgetSnapshot): Promise<void> {
  const db = await openStore();
  try {
    return await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("widgets", "readwrite");
      const store = tx.objectStore("widgets");
      const request = store.get(snapshot.id);
      request.onsuccess = () => {
        const previous: unknown = request.result;
        if (
          isRecord(previous) &&
          isRecord(previous.widget) &&
          !supportsDecorations(previous.widget)
        )
          return;
        if (!isLiveWidgetSnapshot(previous) || previous.revision < snapshot.revision) {
          store.put({ ...snapshot, widget: versioned(snapshot.widget) }, snapshot.id);
        }
      };

      tx.oncomplete = () => {
        resolve();
      };

      tx.onabort = () => {
        reject(tx.error);
      };
    });
  } finally {
    db.close();
  }
}
