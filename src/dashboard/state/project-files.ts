import { isRecord } from "../../shared/index.js";
import type { Project } from "../../shared/scene/scene.js";
import { blobToDataUrl, getAssetBlob, restoreAssetBlobs } from "./asset-store.js";
import { imageId, projectImageIds } from "./project-images.js";

async function readImage(id: string): Promise<string> {
  const blob = await getAssetBlob(id);
  if (!blob) throw Error("A project image is missing.");
  return blobToDataUrl(blob);
}

export async function snapshotImages(ids: string[]): Promise<Record<string, string> | undefined> {
  if (!ids.length) return;

  const images: Record<string, string> = {};
  await Promise.all(
    ids.map(async (id) => {
      images[id] = id.startsWith("data:image/") ? id : await readImage(id);
    }),
  );
  return images;
}

export async function packImages(project: Project): Promise<Record<string, string>> {
  const images: Record<string, string> = {};
  for (const id of projectImageIds(project)) images[id] = await readImage(id);
  return images;
}

export async function decodeImages(
  projects: Project[],
  images: unknown,
  cached = false,
): Promise<Map<string, Blob>> {
  if (!isRecord(images)) throw Error("Invalid project images.");

  const blobs = new Map<string, Blob>();

  const ids = new Set(projects.flatMap((project) => [...projectImageIds(project)]));
  for (const id of ids) {
    const url = images[id];
    if (typeof url !== "string" || !url.startsWith("data:image/"))
      throw Error("Missing project image.");

    if (!/^img-[a-f0-9]{64}$/.test(id)) throw Error("Invalid image ID.");
    if (cached && (await getAssetBlob(id))) continue;

    const blob = await (await fetch(url)).blob();
    if ((await imageId(blob)) !== id) throw Error("Corrupt project image.");

    blobs.set(id, blob);
  }

  return blobs;
}

export async function unpackImages(project: Project, images: unknown): Promise<void> {
  await restoreAssetBlobs(await decodeImages([project], images, true));
}
