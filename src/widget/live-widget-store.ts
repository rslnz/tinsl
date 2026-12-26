import { type DBSchema, type IDBPDatabase, openDB } from "idb";
import { versioned } from "../shared/decoration-format.js";
import { isLiveWidgetSnapshot, type LiveWidgetSnapshot } from "../shared/index.js";
import { writeStore } from "../shared/write-store.js";

interface LiveDB extends DBSchema {
  widgets: { key: string; value: LiveWidgetSnapshot };
}

async function withStore<T>(run: (db: IDBPDatabase<LiveDB>) => Promise<T>): Promise<T> {
  const db = await openDB<LiveDB>("tinsl-live-widgets", 1, {
    upgrade(db) {
      db.createObjectStore("widgets");
    },
  });

  try {
    return await run(db);
  } finally {
    db.close();
  }
}

export function loadLiveWidget(id: string): Promise<LiveWidgetSnapshot | null> {
  return withStore(async (db) => {
    const value = await db.get("widgets", id);
    return isLiveWidgetSnapshot(value) && value.id === id ? value : null;
  });
}

export function saveLiveWidget(snapshot: LiveWidgetSnapshot): Promise<void> {
  return withStore((db) =>
    writeStore(db, "widgets", async (store) => {
      const previous = await store.get(snapshot.id);
      if (
        previous !== undefined &&
        (!isLiveWidgetSnapshot(previous) ||
          previous.id !== snapshot.id ||
          previous.revision >= snapshot.revision)
      )
        return;

      await store.put({ ...snapshot, widget: versioned(snapshot.widget) }, snapshot.id);
    }),
  );
}
