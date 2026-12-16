import type { Project } from "../../shared/scene/scene.js";
import { isUrlRef } from "../../shared/widget/codec.js";
import type { ImageLibrary } from "./image-library.js";

export async function imageId(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0"));

  return `img-${hash.join("")}`;
}

async function validateImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw Error("Choose an image");

  const image = new Image();
  const url = URL.createObjectURL(file);

  try {
    image.src = url;
    await image.decode();
    return await imageId(file);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function storeImages(files: File[], library: ImageLibrary): Promise<string[]> {
  const ids = await Promise.all(files.map(validateImage));
  const blobs = new Map<string, Blob>();

  files.forEach((file, i) => {
    const id = ids[i];
    if (id) blobs.set(id, file);
  });

  await library.save(blobs);
  return ids;
}

function* imageNodes(project: Project) {
  for (const { effect, weather } of Object.values(project.styles)) {
    yield effect;
    yield weather;
    yield* Object.values(effect.segmentOverrides ?? {});
  }
}

export function projectImageIds(project: Project): Set<string> {
  const ids = new Set<string>();

  for (const node of imageNodes(project)) {
    for (const id of [node.asset, ...(node.assets ?? [])]) {
      if (id && !isUrlRef(id)) ids.add(id);
    }
  }

  return ids;
}
