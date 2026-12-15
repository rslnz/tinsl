import { getAssetBlob, restoreAssetBlobs } from "./asset-store.js";

export interface ImageLibrary {
  read: (id: string) => Promise<Blob | null>;
  save: (files: Map<string, Blob>) => Promise<void>;
}

export const projectImages: ImageLibrary = { read: getAssetBlob, save: restoreAssetBlobs };
