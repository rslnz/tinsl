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

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function packImages(projects: Project | Project[]): Promise<Record<string, string>> {
  const list = Array.isArray(projects) ? projects : [projects];
  const ids = [...new Set(list.flatMap((project) => [...projectImageIds(project)]))];
  return (await snapshotImages(ids)) ?? {};
}

async function decodeImages(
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

export async function unpackImages(
  projects: Project | Project[],
  images: unknown,
  cached = true,
): Promise<void> {
  const list = Array.isArray(projects) ? projects : [projects];
  await restoreAssetBlobs(await decodeImages(list, images, cached));
}
