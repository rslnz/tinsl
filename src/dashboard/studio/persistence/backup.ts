import type { Project, Scene } from "../../../shared/scene/scene.js";
import { isSceneProject } from "../../../shared/scene/validation.js";
import { isRecord } from "../../../shared/widget/schema.js";
import { packImages } from "../../state/project-files.js";
import { isSavedWidget, type SavedWidget } from "./widget-storage.js";

type Destination = Pick<Scene, "name" | "key">;

export interface Backup {
  version: 1;
  scenes: Destination[];
  project: Project;
  widgets?: SavedWidget[];
  images: Record<string, unknown>;
}

export type Contents = Omit<Backup, "images" | "version">;

export async function downloadBackup({
  project,
  scenes,
  widgets: savedWidgets = [],
}: Contents): Promise<void> {
  const images = await packImages(project);

  for (const entry of savedWidgets) {
    Object.assign(images, await packImages(entry.document.project));
  }

  const backup: Backup = {
    version: 1,
    scenes: scenes.map(({ name, key }) => ({ name, key })),
    project,
    ...(savedWidgets.length ? { widgets: savedWidgets } : undefined),
    images,
  };

  const blob = new Blob([JSON.stringify(backup)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "tinsl-project.json";
  link.click();

  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

function validateIds(project: Project) {
  const ids = new Set<string>();
  for (const item of project.items) {
    if (!item.id || ids.has(item.id)) throw Error("Invalid decoration ID.");
    ids.add(item.id);
  }
}

export function parseBackup(value: unknown): Backup {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    !isSceneProject(value.project) ||
    !isRecord(value.images) ||
    !Array.isArray(value.scenes)
  )
    throw Error("Invalid project backup.");

  validateIds(value.project);
  const scenes = value.scenes.map((entry: unknown) => {
    if (!isRecord(entry) || typeof entry.name !== "string" || typeof entry.key !== "string")
      throw Error("Invalid scene.");

    return { name: entry.name, key: entry.key };
  });

  if (value.project.items.some((item) => !item.missingScene && !scenes[item.scene]))
    throw Error("Missing scene.");

  if (new Set(scenes.map((scene) => scene.key)).size !== scenes.length)
    throw Error("Duplicate scene.");
  const widgets = value.widgets;
  if (widgets !== undefined && (!Array.isArray(widgets) || !widgets.every(isSavedWidget)))
    throw Error("Invalid widgets in backup.");

  for (const widget of widgets ?? []) validateIds(widget.document.project);

  return {
    version: 1,
    scenes,
    project: value.project,
    ...(widgets ? { widgets } : undefined),
    images: value.images,
  };
}

export function destinations(backup: Contents, scenes: Scene[]) {
  return backup.scenes.map(
    (old) =>
      scenes.find((entry) => entry.key === old.key)?.key ??
      scenes.find((entry) => entry.name === old.name)?.key ??
      "",
  );
}
