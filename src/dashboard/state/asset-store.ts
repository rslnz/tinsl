import { decodeAnimatedImage, type LoadedImage } from "../../renderer/index.js";

const DB_NAME = "obs-widgets-img";
const STORE_NAME = "images";

let dbPromise: Promise<IDBDatabase | null> | null = null;

export async function openAssetDb(): Promise<IDBDatabase | null> {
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

export async function decodeBlobToImage(
  blob: Blob,
  id: string,
): Promise<{ image: LoadedImage; previewUrl: string }> {
  const previewUrl = URL.createObjectURL(blob);
  const image = await new Promise<LoadedImage>((resolve, reject) => {
    const img = new Image() as LoadedImage;
    img._id = id;
    img.onload = () => resolve(img);
    img.onerror = () => {
      URL.revokeObjectURL(previewUrl);
      reject(Error("Could not decode image"));
    };

    img.src = previewUrl;
  });

  try {
    const buf = await blob.arrayBuffer();
    const anim = await decodeAnimatedImage(buf, blob.type);
    if (anim) image._gif = anim;
  } catch {
    // Static image fallback
  }

  return { image, previewUrl };
}

export async function restoreAssetBlobs(blobs: Map<string, Blob>): Promise<void> {
  if (!blobs.size) return;

  const db = await openAssetDb();
  if (!db) throw new Error("Unable to open project image storage");

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);

    for (const [id, blob] of blobs) tx.objectStore(STORE_NAME).put(blob, id);
  });
}
