import { type Project, type Scene, sourceKey } from "../../../shared/scene/scene.js";
import { isSceneProject } from "../../../shared/scene/validation.js";
import { isRecord } from "../../../shared/widget/schema.js";
import { packImages, unpackImages } from "../../state/project-files.js";
import { reattach } from "../obs/reconcile.js";
import {
  isSavedWidget,
  type LocalWidget,
  type SavedWidget,
  serializeWidget,
} from "./widget-storage.js";

type Destination = Pick<Scene, "name" | "key">;

export interface Backup {
  version: 1;
  scenes: Destination[];
  project: Project;
  widgets?: SavedWidget[];
  images: Record<string, unknown>;
}

export async function downloadBackup(
  project: Project,
  scenes: Scene[],
  widgets: LocalWidget[] = [],
): Promise<void> {
  const savedWidgets = widgets
    .map(serializeWidget)
    .filter((entry): entry is SavedWidget => entry !== null);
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

export function parseBackup(value: unknown): Backup {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    !isSceneProject(value.project) ||
    !isRecord(value.images) ||
    !Array.isArray(value.scenes)
  )
    throw Error("Invalid project backup.");

  const scenes = value.scenes.map((entry: unknown) => {
    if (!isRecord(entry) || typeof entry.name !== "string" || typeof entry.key !== "string")
      throw Error("Invalid scene.");

    return { name: entry.name, key: entry.key };
  });

  if (value.project.items.some((item) => !item.missingScene && !scenes[item.scene]))
    throw Error("Missing scene.");

  const widgets = value.widgets;
  if (widgets !== undefined && (!Array.isArray(widgets) || !widgets.every(isSavedWidget)))
    throw Error("Invalid widgets in backup.");

  return {
    version: 1,
    scenes,
    project: value.project,
    ...(widgets ? { widgets } : undefined),
    images: value.images,
  };
}

export function destinations(backup: Backup, scenes: Scene[]) {
  return backup.scenes.map(
    (old) =>
      scenes.find((entry) => entry.key === old.key)?.key ??
      scenes.find((entry) => entry.name === old.name)?.key ??
      "",
  );
}

export async function restoreBackup(
  backup: Backup,
  scenes: Scene[],
  keys: string[],
): Promise<Project> {
  const { project } = backup;
  const items = project.items.map((item) => {
    const key = item.missingScene ?? keys[item.scene];
    const index = scenes.findIndex((entry) => entry.key === key);
    const scene = scenes[index];
    if (!scene) return { ...item, scene: -1, missingScene: key || backup.scenes[item.scene]?.key };

    const next = { ...item, scene: index };
    delete next.missingScene;

    if (item.target.input && !scene.sources.some((src) => src.id === sourceKey(item.target))) {
      const matches = scene.sources.filter((src) => src.input === item.target.input);
      if (matches.length === 1 && matches[0])
        next.target = { ...item.target, id: matches[0].id, uid: undefined };
    }

    return reattach(next, scene);
  });

  await unpackImages(project, backup.images);
  return { items, styles: project.styles };
}

export async function restoreBackupWidgets(backup: Backup): Promise<SavedWidget[]> {
  const widgets = backup.widgets ?? [];

  for (const entry of widgets) {
    await unpackImages(entry.document.project, backup.images);
  }

  return widgets;
}
