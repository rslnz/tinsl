import { decodeAnimatedImage, type LoadedImage } from "../../renderer/index.js";

const DB_NAME = "obs-widgets-img";
const STORE_NAME = "images";

let dbPromise: Promise<IDBDatabase | null> | null = null;

export function openAssetDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE_NAME)) {
          req.result.createObjectStore(STORE_NAME);
        }
      };

      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function putAssetBlob(id: string, blob: Blob): Promise<void> {
  const db = await openAssetDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(blob, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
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

export async function deleteAssetBlob(id: string): Promise<void> {
  const db = await openAssetDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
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
    img.onerror = reject;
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
