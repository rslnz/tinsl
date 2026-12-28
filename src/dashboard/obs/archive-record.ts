import { DECORATION_VERSION, versioned } from "../../shared/decoration-format.js";
import { placementPath } from "../../shared/geometry/decoration-transform.js";
import type { Video } from "../../shared/geometry/obs-geometry.js";
import { pointFromPosition, pointPosition } from "../../shared/geometry/point-shape.js";
import { isRecord } from "../../shared/index.js";
import { migrateProject } from "../../shared/scene/migration.js";
import { batchesFor, batchKey, outputFrame } from "../../shared/scene/output.js";
import {
  type Box,
  custom,
  H,
  type Placement,
  type Project,
  projectMetadata,
  type Scene,
  W,
} from "../../shared/scene/scene.js";
import { checkProjectFormat, isSceneProject } from "../../shared/scene/validation.js";
import { mergeHidden } from "../../shared/scene/visibility.js";
import type { Point2D } from "../../shared/widget/schema.js";
import { projectImageIds } from "../state/project-images.js";
import type { Binding } from "./bindings.js";

export interface Archive {
  version: 1;
  id: string;
  revision: number;
  scene: string;
  project: Project;
  box: Box;
}

export interface ParsedArchive {
  archive: Archive;
  migrated: boolean;
}

export function parseArchive(json: unknown): ParsedArchive | undefined {
  if (typeof json !== "string") return;

  let entry: unknown;
  try {
    entry = JSON.parse(json);
  } catch {
    return;
  }

  if (isRecord(entry)) checkProjectFormat(entry.project);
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

  const project = migrateProject(entry.project);
  const first = project.items[0];
  if (!first || project.items.some((item) => batchKey(item) !== batchKey(first))) return;

  const archive: Archive = {
    ...entry,
    version: 1,
    id: entry.id,
    revision: Number(entry.revision),
    scene: entry.scene,
    project,
    box: entry.box as Box,
  };
  return { archive, migrated: entry.project.schemaVersion !== DECORATION_VERSION };
}

export function preserveArchiveFields(next: Archive, previous?: Archive): Archive {
  if (!previous || previous.id !== next.id || previous.scene !== next.scene) return next;
  return {
    ...previous,
    ...next,
    project: { ...projectMetadata(previous.project), ...next.project },
  };
}

export function archiveImages(settings: Record<string, unknown>, project: Project) {
  const images: Record<string, string> = {};

  for (const id of projectImageIds(project)) {
    const value = settings[`tinsl_${id}`];
    if (typeof value === "string" && value.startsWith("data:image/")) images[id] = value;
  }

  return images;
}

export function archiveDelta(
  record: Archive,
  previous: Set<string>,
  images: Record<string, string>,
  clearLegacy = false,
) {
  const fields: Record<string, string> = { tinsl: JSON.stringify(record) };
  const current = projectImageIds(record.project);

  if (clearLegacy) fields.tinslState = "";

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

function shiftProjectItems(
  project: Project,
  dxPx: number,
  dyPx: number,
  video: Video,
): Placement[] {
  return project.items.map((item) => {
    // Reattachment converts fixed geometry from the archived resolution to the current one.
    const size = item.pixelCanvas ?? video;
    const dx = (dxPx * W) / size.width;
    const dy = (dyPx * H) / size.height;
    const [left, top, w, h] = item.target.box;
    const target =
      custom(item.target) && !item.target.input
        ? { ...item.target, box: [left + dx, top + dy, w, h] as Box }
        : item.target;

    if (item.pointShape) {
      if (target !== item.target) return { ...item, target };
      const [x, y] = pointPosition(target.box, item.pointShape);
      const pointShape = pointFromPosition(target.box, [x + dx, y + dy], item.pointShape);
      return { ...item, pointShape };
    }

    const path = placementPath(item, project.styles[item.style]?.kind);
    const points = path.points.map(([x, y]): Point2D => [x + dx, y + dy]);
    return { ...item, points, closed: path.closed, target, rotationBase: undefined };
  });
}

export function applyOverlayPosition(
  archive: Archive,
  pos: [number, number] | undefined,
  video: Video,
): Archive {
  if (!pos || !archive.box) return archive;
  const dxPx = pos[0] - archive.box[0];
  const dyPx = pos[1] - archive.box[1];
  if (Math.abs(dxPx) < 1 && Math.abs(dyPx) < 1) return archive;

  const items = shiftProjectItems(archive.project, dxPx, dyPx, video);
  return {
    ...archive,
    box: [pos[0], pos[1], archive.box[2], archive.box[3]],
    project: versioned({ ...archive.project, items }),
  };
}

// The last confirmed archive may still refer to the old layer of a moved input.
export function hasNewerBinding(
  bindings: Record<string, Binding>,
  prefix: string,
  source: Binding,
) {
  return Object.entries(bindings).some(
    ([key, local]) =>
      key.startsWith(prefix) && local.id === source.id && local.revision > source.revision,
  );
}

export function appendProject(target: Project, part: Project) {
  // A merged scene is validated again. Unmarked projects use the v1 point bounds.
  target.schemaVersion = DECORATION_VERSION;
  target.items.push(...part.items);
  target.styles = { ...target.styles, ...part.styles };
  Object.assign(target, mergeHidden([target, part]));
}
