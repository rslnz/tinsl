import { isRecord } from "../../../shared/index.js";
import { migrateProject } from "../../../shared/scene/migration.js";
import { hiddenSourceScene, type Project, type Scene } from "../../../shared/scene/scene.js";
import { checkProjectFormat, isSceneProject } from "../../../shared/scene/validation.js";
import { downloadBlob, packImages } from "../../state/project-files.js";
import { isSavedWidget, migrateWidget, type SavedWidget } from "./widget-storage.js";

type Destination = Pick<Scene, "name" | "key">;

export interface Backup {
  version: 1;
  scenes: Destination[];
  project: Project;
  widgets?: SavedWidget[];
  images: Record<string, unknown>;
}

export type Contents = Omit<Backup, "images" | "version">;

function destination({
  sources: _sources,
  disabled: _disabled,
  ...fields
}: Destination & Partial<Scene>): Destination {
  return fields;
}

export function encodeBackup(
  { project, scenes, widgets = [], ...fields }: Contents,
  images: Backup["images"],
): Backup {
  return {
    ...fields,
    version: 1,
    // Live OBS scenes may carry private catalog data outside the backup.
    scenes: scenes.map((scene) =>
      "sources" in scene ? { name: scene.name, key: scene.key } : scene,
    ),
    project: migrateProject(project),
    ...(widgets.length ? { widgets: widgets.map(migrateWidget) } : undefined),
    images,
  };
}

export async function downloadBackup(
  data: Contents,
  filename = "tinsl-project.json",
): Promise<void> {
  const images = await packImages([
    data.project,
    ...(data.widgets ?? []).map((entry) => entry.document.project),
  ]);
  const backup = encodeBackup(data, images);
  downloadBlob(new Blob([JSON.stringify(backup)], { type: "application/json" }), filename);
}

export function parseBackup(value: unknown): Backup {
  if (isRecord(value)) checkProjectFormat(value.project);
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

    return destination({ ...entry, name: entry.name, key: entry.key });
  });

  if (value.project.items.some((item) => !item.missingScene && !scenes[item.scene]))
    throw Error("Missing scene.");
  if (value.project.hiddenScenes?.some((scene) => !scenes[scene])) throw Error("Missing scene.");
  if (
    value.project.hiddenSources?.some((entry) => {
      const scene = hiddenSourceScene(entry);
      return scene === undefined || !scenes[scene];
    })
  )
    throw Error("Missing scene.");

  if (new Set(scenes.map((scene) => scene.key)).size !== scenes.length)
    throw Error("Duplicate scene.");
  if (value.widgets !== undefined && !Array.isArray(value.widgets))
    throw Error("Invalid widgets in backup.");
  const widgets = value.widgets?.map((entry: unknown) => {
    if (isRecord(entry) && isRecord(entry.document)) checkProjectFormat(entry.document.project);
    if (!isSavedWidget(entry)) throw Error("Invalid widgets in backup.");
    return migrateWidget(entry);
  });

  return {
    ...value,
    version: 1,
    scenes,
    project: migrateProject(value.project),
    ...(widgets ? { widgets } : undefined),
    images: value.images,
  };
}

export function destinations(backup: Contents, scenes: Scene[]) {
  // Reserve all exact matches before falling back to names, regardless of file order.
  const available = new Set(scenes.map((entry) => entry.key));
  const matches = backup.scenes.map(({ key }) => (available.delete(key) ? key : ""));
  return backup.scenes.map(({ name }, i) => {
    if (matches[i]) return matches[i];
    const match = scenes.find((entry) => entry.name === name && available.has(entry.key));
    if (!match) return "";
    available.delete(match.key);
    return match.key;
  });
}
