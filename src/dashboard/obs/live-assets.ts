import { blobToDataUrl, getAssetBlob } from "../state/asset-store.js";

export class LiveAssets {
  private cache = new Map<string, Promise<string>>();

  async forSnapshot(ids: string[]): Promise<Record<string, string> | undefined> {
    if (!ids.length) return undefined;

    const images: Record<string, string> = {};

    await Promise.all(
      ids.map(async (id) => {
        if (id.startsWith("data:image/")) {
          images[id] = id;
          return;
        }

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

  private async read(id: string): Promise<string> {
    const blob = await getAssetBlob(id);

    if (!blob) {
      throw new Error("A local image could not be loaded");
    }

    return blobToDataUrl(blob);
  }
}
