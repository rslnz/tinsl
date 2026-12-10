import { type EditorAppState, isRecord, localAssetIds } from "../../shared/index.js";
import { blobToDataUrl, getAssetBlob, restoreAssetBlobs } from "./asset-store.js";
import { readEditorProject } from "./editor-project.js";
import { persistAppState } from "./editor-store.js";

function assetIds(project: EditorAppState): Set<string> {
  return new Set(project.widgets.flatMap(({ config }) => localAssetIds(config)));
}

export async function downloadProject(project: EditorAppState): Promise<void> {
  const entries = await Promise.all(
    [...assetIds(project)].map(async (id) => {
      const blob = await getAssetBlob(id);
      if (!blob) throw new Error("A project image could not be loaded");

      return [id, await blobToDataUrl(blob)] as const;
    }),
  );

  const data = JSON.stringify({ version: 1, project, images: Object.fromEntries(entries) });
  const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));

  const link = document.createElement("a");
  link.href = url;
  link.download = "tinsl-project.json";
  link.click();

  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function restoreProject(file: File): Promise<void> {
  const backup: unknown = JSON.parse(await file.text());
  if (!isRecord(backup) || backup.version !== 1 || !isRecord(backup.images)) {
    throw new Error("Invalid tinsl project backup");
  }

  const project = readEditorProject(backup.project);
  if (!project) throw new Error("Invalid tinsl project");

  const images = backup.images;
  const entries = await Promise.all(
    [...assetIds(project)].map(async (id) => {
      const url = images[id];
      if (typeof url !== "string" || !/^data:[^,]*;base64,/i.test(url))
        throw new Error("Missing project image");

      const response = await fetch(url);
      return [id, await response.blob()] as const;
    }),
  );

  await restoreAssetBlobs(new Map(entries));
  if (!persistAppState(project)) throw new Error("Unable to save the restored project");
}
