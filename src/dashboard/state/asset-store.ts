import { decodeAnimatedImage, type LoadedImage } from "../../renderer/index.js";

const DB_NAME = "obs-widgets-img";
const STORE_NAME = "images";

let dbPromise: Promise<IDBDatabase | null> | null = null;

async function openAssetDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE_NAME)) {
          req.result.createObjectStore(STORE_NAME);
        }
      };

      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => {
          dbPromise = null;
        };

        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };

        resolve(db);
      };

      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  const db = await dbPromise;
  if (!db) dbPromise = null;

  return db;
}

export async function getAssetBlob(id: string): Promise<Blob | null> {
  const db = await openAssetDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const req = db.transaction(STORE_NAME).objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result instanceof Blob ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function decodeBlobToImage(blob: Blob): Promise<LoadedImage> {
  const previewUrl = URL.createObjectURL(blob);
  try {
    const image = await new Promise<LoadedImage>((resolve, reject) => {
      const img = new Image() as LoadedImage;
      img.onload = () => resolve(img);
      img.onerror = () => reject(Error("Could not decode image"));
      img.src = previewUrl;
    });

    try {
      const buf = await blob.arrayBuffer();
      const anim = await decodeAnimatedImage(buf, blob.type);
      if (anim) image._gif = anim;
    } catch {
      // Static image fallback
    }

    return image;
  } finally {
    URL.revokeObjectURL(previewUrl);
  }
}

async function writeAssets(required: boolean, run: (store: IDBObjectStore) => void): Promise<void> {
  const db = await openAssetDb();
  if (!db) {
    if (required) throw new Error("Unable to open project image storage");
    return;
  }

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    tx.onerror = () => reject(tx.error);
    run(tx.objectStore(STORE_NAME));
  });
}

export async function restoreAssetBlobs(blobs: Map<string, Blob>): Promise<void> {
  if (!blobs.size) return;
  await writeAssets(true, (store) => {
    for (const [id, blob] of blobs) store.put(blob, id);
  });
}

export async function deleteAssetBlob(id: string): Promise<void> {
  await writeAssets(false, (store) => {
    store.delete(id);
  });
}
