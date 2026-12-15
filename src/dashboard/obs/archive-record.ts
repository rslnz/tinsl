import { isRecord } from "../../shared/index.js";
import type { Video } from "../../shared/obs-geometry.js";
import type { Box, Project, Scene } from "../../shared/scene.js";
import { batchesFor, batchKey, outputFrame } from "../../shared/scene-output.js";
import { isSceneProject } from "../../shared/scene-validation.js";
import { projectImageIds } from "../state/project-images.js";

export interface Archive {
  version: 1;
  id: string;
  revision: number;
  scene: string;
  project: Project;
  box: Box;
}

export function parseArchive(json: unknown): Archive | undefined {
  if (typeof json !== "string") return;

  let entry: unknown;
  try {
    entry = JSON.parse(json);
  } catch {
    return;
  }

  if (
    !isRecord(entry) ||
    entry.version !== 1 ||
    typeof entry.id !== "string" ||
    typeof entry.scene !== "string" ||
    !isSceneProject(entry.project) ||
    !Number.isSafeInteger(entry.revision) ||
    !Array.isArray(entry.box) ||
    entry.box.length !== 4 ||
    !entry.box.every(Number.isFinite)
  )
    return;

  const project = entry.project;
  const first = project.items[0];
  if (!first || project.items.some((item) => batchKey(item) !== batchKey(first))) return;

  return {
    version: 1,
    id: entry.id,
    revision: Number(entry.revision),
    scene: entry.scene,
    project,
    box: entry.box as Box,
  };
}

export function archiveImages(settings: Record<string, unknown>, project: Project) {
  const images: Record<string, string> = {};
  let original: unknown;
  try {
    if (typeof settings.tinsl === "string") original = JSON.parse(settings.tinsl);
  } catch {
    original = undefined;
  }

  const legacy = isRecord(original) ? original.images : undefined;

  for (const id of projectImageIds(project)) {
    const value = settings[`tinsl_${id}`] ?? (isRecord(legacy) ? legacy[id] : undefined);
    if (typeof value === "string" && value.startsWith("data:image/")) images[id] = value;
  }

  return images;
}

export function archiveDelta(
  record: Archive,
  previous: Set<string>,
  images: Record<string, string>,
  embedded = false,
) {
  const fields: Record<string, string> = {};
  const current = projectImageIds(record.project);

  // Old archives keep their original inline files until the last one is removed.
  const keep = embedded && [...current].some((id) => previous.has(id));
  if (keep) fields.tinslState = JSON.stringify(record);
  else {
    fields.tinsl = JSON.stringify(record);
    if (embedded) fields.tinslState = "";
  }

  for (const id of previous) {
    if (!current.has(id)) fields[`tinsl_${id}`] = "";
  }

  for (const [id, value] of Object.entries(images)) fields[`tinsl_${id}`] = value;

  return fields;
}

// A scene rollback restores both OBS transforms. Replaying the newer position delta here
// would move just the overlay a second time.
export function recoverPosition(
  latest: Archive,
  saved: Archive,
  scene: Scene,
  video: Video,
): Archive {
  const target = latest.project.items[0]?.target;
  const old = saved.project.items[0]?.target;
  if (!target?.input || !old || target.id !== old.id || latest.scene !== saved.scene) return latest;

  const current = scene.sources.find((source) => source.id === target.id);
  if (!current || !old.box.every((n, i) => n === current.box[i])) return latest;
  if (target.box.every((n, i) => n === current.box[i])) return latest;

  const items = latest.project.items.map((item) => ({
    ...item,
    target: { ...item.target, box: current.box },
  }));
  const project = { ...latest.project, items };
  const batch = batchesFor(project).values().next().value;
  if (!batch) return latest;

  return { ...latest, project, box: outputFrame(batch, video, true).box };
}
