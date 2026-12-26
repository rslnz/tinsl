import { type DBSchema, type IDBPDatabase, openDB } from "idb";
import { decodeAnimatedImage, type LoadedImage } from "../../renderer/index.js";
import { writeStore } from "../../shared/write-store.js";

interface AssetDB extends DBSchema {
  images: { key: string; value: Blob };
}

let dbPromise: Promise<IDBPDatabase<AssetDB> | null> | undefined;

async function connect() {
  const db = await openDB<AssetDB>("obs-widgets-img", 1, {
    upgrade(db) {
      db.createObjectStore("images");
    },
    blocking() {
      db.close();
      dbPromise = undefined;
    },
    terminated() {
      dbPromise = undefined;
    },
  });
  return db;
}

function openAssetDb() {
  dbPromise ??= connect().catch(() => {
    dbPromise = undefined;
    return null;
  });
  return dbPromise;
}

export async function getAssetBlob(id: string): Promise<Blob | null> {
  const db = await openAssetDb();
  const value = await db?.get("images", id).catch(() => null);
  return value instanceof Blob ? value : null;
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

export async function restoreAssetBlobs(blobs: Map<string, Blob>): Promise<void> {
  if (!blobs.size) return;
  const db = await openAssetDb();
  if (!db) throw new Error("Unable to open project image storage");

  await writeStore(db, "images", async (store) => {
    await Promise.all(Array.from(blobs, async ([id, blob]) => store.put(blob, id)));
  });
}

export async function deleteAssetBlob(id: string): Promise<void> {
  const db = await openAssetDb();
  await db?.delete("images", id);
}
