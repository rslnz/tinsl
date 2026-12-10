import { blobToDataUrl, getAssetBlob } from "../state/asset-store.js";

export class LiveAssets {
  private cache = new Map<string, Promise<string>>();
  private signature = "";
  private pending = false;

  async forSnapshot(bindingId: string, ids: string[]): Promise<Record<string, string> | undefined> {
    const signature = JSON.stringify([bindingId, ...ids.slice().sort()]);
    if (signature !== this.signature) {
      this.signature = signature;
      this.pending = true;
    }
    if (!ids.length || !this.pending) return undefined;

    const images: Record<string, string> = {};
    await Promise.all(
      ids.map(async (id) => {
        let image = this.cache.get(id);
        if (!image) {
          image = this.read(id).catch((error: unknown) => {
            this.cache.delete(id);
            throw error;
          });
          this.cache.set(id, image);
        }
        images[id] = await image;
      }),
    );
    return images;
  }

  markSent(bindingId: string, ids: string[]): void {
    const signature = JSON.stringify([bindingId, ...ids.slice().sort()]);
    if (signature === this.signature && this.pending) {
      this.pending = false;
    }
  }

  reset(): void {
    this.signature = "";
  }

  private async read(id: string): Promise<string> {
    const blob = await getAssetBlob(id);
    if (!blob) {
      throw new Error("A local image could not be loaded");
    }
    return blobToDataUrl(blob);
  }
}
