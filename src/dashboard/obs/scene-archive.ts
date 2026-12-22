import { UnsupportedDecorations, versioned } from "../../shared/decoration-format.js";
import type { Video } from "../../shared/geometry/obs-geometry.js";
import { isRecord } from "../../shared/index.js";
import { normalizeWidgetUrl } from "../../shared/routes.js";
import { batchKey, type OutputBatch } from "../../shared/scene/output.js";
import {
  type Box,
  closedPath,
  custom,
  H,
  type Placement,
  type Project,
  pathOf,
  type Scene,
  W,
} from "../../shared/scene/scene.js";
import type { Point2D } from "../../shared/widget/schema.js";
import { snapshotImages, unpackImages } from "../state/project-files.js";
import { projectImageIds } from "../state/project-images.js";
import {
  type Archive,
  archiveDelta,
  archiveImages,
  parseArchive,
  recoverPosition,
} from "./archive-record.js";
import { type Binding, loadBindings, saveBinding, widgetUrl } from "./bindings.js";
import { canCheckpoint, checkpoint, readCheckpoint } from "./checkpoint.js";
import type { ObsClient } from "./client.js";
import { requests, supportsArchive } from "./features.js";
import { type BrowserInput, isLiveInput } from "./sources.js";
import type { ObsSession } from "./use-obs-connection.js";

export function prefixFor(scope: string, scene: Scene): string {
  return `studio:${JSON.stringify([scope, scene.key])}:`;
}

export async function verifyItem(
  client: ObsClient,
  sceneName: string,
  sceneItemId: number,
  expected: string,
) {
  if (!(await requests(client)).has("GetSceneItemPrivateSettings")) return;

  const { sceneItemSettings } = await client.request("GetSceneItemPrivateSettings", {
    sceneName,
    sceneItemId,
  });
  if (!isRecord(sceneItemSettings) || sceneItemSettings.tinsl === undefined) return;

  let value: unknown = null;
  if (typeof sceneItemSettings.tinsl === "string") {
    try {
      value = JSON.parse(sceneItemSettings.tinsl);
    } catch {
      value = null;
    }
  }

  if (!isRecord(value) || value.version !== 1 || value.id !== expected)
    throw Error("OBS source changed. Refresh scenes first.");
}

export interface Restored {
  archive: Archive;
  binding: Binding;
  files: Set<string>;
  embedded: boolean;
  fallback?: boolean;
  saved?: Archive;
  rolledBack?: boolean;
}

interface ArchiveUpdate {
  scene: Scene;
  batch: OutputBatch;
  binding: Binding;
  box: Box;
  previous?: Restored;
  sceneItemId: number;
  moved: boolean;
}

export async function saveArchive(
  session: ObsSession,
  update: ArchiveUpdate,
): Promise<Restored | undefined> {
  if (!supportsArchive(await requests(session.client))) return;

  const { scene, batch, binding, box, previous, sceneItemId, moved } = update;
  const project = versioned({ items: batch.items, styles: batch.styles });
  const archive: Archive = {
    version: 1,
    id: binding.id,
    revision: binding.revision,
    scene: scene.key,
    project,
    box,
  };

  if (moved && previous && (await canCheckpoint(session.client))) {
    await checkpoint(session.client, binding.id, archive);
    return { ...previous, archive, binding };
  }

  const files = projectImageIds(project);
  const embedded = !!previous?.embedded && [...files].some((id) => previous.files.has(id));
  const record = { archive, binding, files, embedded };
  await storeArchive(session, record, previous, scene.name, sceneItemId, batch.key);

  return record;
}

async function storeArchive(
  session: ObsSession,
  record: Restored,
  previous: Restored | undefined,
  sceneName: string,
  sceneItemId: number,
  target: string,
): Promise<void> {
  const { client } = session;
  const { binding, archive, files } = record;
  const inputName = binding.inputName;
  if (!inputName) throw Error("OBS source changed.");

  const known = previous?.files ?? new Set<string>();
  const added = [...files].filter((id) => !known.has(id));
  const images = await snapshotImages(added);

  const { inputSettings } = await client.request("GetInputSettings", { inputName });
  if (!isRecord(inputSettings) || normalizeWidgetUrl(inputSettings.url) !== widgetUrl(binding))
    throw Error("OBS source changed.");

  await client.request("SetSourcePrivateSettings", {
    sourceName: inputName,
    sourceSettings: archiveDelta(archive, known, images ?? {}, previous?.embedded),
  });

  if (images) await confirmImages(client, inputName, images);

  const first = previous?.archive.project.items[0];
  if (
    (!first || batchKey(first) !== target) &&
    (await requests(client)).has("SetSceneItemPrivateSettings")
  )
    await client.request("SetSceneItemPrivateSettings", {
      sceneName,
      sceneItemId,
      sceneItemSettings: { tinsl: JSON.stringify({ version: 1, id: binding.id, target }) },
    });

  await checkpoint(client, binding.id, archive);
}

async function confirmImages(
  client: ObsClient,
  sourceName: string,
  images: Record<string, string>,
) {
  const { sourceSettings } = await client.request("GetSourcePrivateSettings", { sourceName });

  if (
    !isRecord(sourceSettings) ||
    Object.entries(images).some(([id, value]) => sourceSettings[`tinsl_${id}`] !== value)
  )
    throw Error("OBS did not confirm the uploaded images.");
}

async function readSource(client: ObsClient, input: BrowserInput, id: string, cached?: Restored) {
  const latest = await readCheckpoint(client, id);
  if (
    latest &&
    cached?.binding.id === id &&
    latest.revision >= cached.archive.revision &&
    [...projectImageIds(latest.project)].every((file) => cached.files.has(file))
  ) {
    return { archive: latest, files: cached.files, embedded: cached.embedded, saved: cached.saved };
  }

  const { sourceSettings } = await client.request("GetSourcePrivateSettings", {
    sourceName: input.name,
  });
  if (!isRecord(sourceSettings)) return;

  const header = sourceSettings.tinslState || sourceSettings.tinsl;
  const saved = parseArchive(header);
  if (typeof header === "string" && header && saved?.id !== id) return;

  return resolveFiles(sourceSettings, saved, latest);
}

async function resolveFiles(
  sourceSettings: Record<string, unknown>,
  saved?: Archive,
  latest?: Archive,
) {
  const archive = latest && (!saved || latest.revision >= saved.revision) ? latest : saved;
  if (!archive) return;

  const restored = await recoverFiles(archive, sourceSettings);
  if (restored) return { ...restored, saved: archive === latest ? saved : undefined };

  if (saved && saved !== archive) {
    const fallback = await recoverFiles(saved, sourceSettings);
    if (fallback) return { ...fallback, fallback: true };
  }

  return;
}

async function recoverFiles(archive: Archive, settings: Record<string, unknown>) {
  const images = archiveImages(settings, archive.project);
  const files = new Set(Object.keys(images));
  const missing = [...projectImageIds(archive.project)].filter((id) => !files.has(id));

  if (missing.length) {
    // A crash can leave the new metadata in OBS before the collection has flushed its files.
    const local = await snapshotImages(missing).catch(() => undefined);
    if (!local) return;

    Object.assign(images, local);
  }

  await unpackImages(archive.project, images);

  const embedded = !!settings.tinslState || [...files].some((file) => !settings[`tinsl_${file}`]);
  return { archive, files, embedded };
}

export async function discoverArchives(
  client: ObsClient,
  inputs: BrowserInput[],
  incompatible: Map<string, string>,
  cached?: Map<string, Restored>,
): Promise<Map<string, Restored>> {
  const archives = new Map<string, Restored>();
  if (!supportsArchive(await requests(client))) return archives;

  for (const input of inputs.filter(isLiveInput)) {
    if (inputs.filter((row) => row.url === input.url).length !== 1) continue;

    const params = new URLSearchParams(new URL(input.url).hash.slice(1));
    const id = params.get("live") ?? "";
    const binding = { id, key: params.get("key") ?? "", inputName: input.name, revision: 0 };
    if (widgetUrl(binding) !== input.url) continue;

    let result: Awaited<ReturnType<typeof readSource>>;
    try {
      result = await readSource(client, input, id, cached?.get(input.name));
    } catch (error) {
      if (error instanceof UnsupportedDecorations) incompatible.set(input.name, error.message);
      continue;
    }

    if (!result) continue;

    binding.revision = result.archive.revision;
    archives.set(input.name, { ...result, binding });
  }

  return archives;
}

function shiftProjectItems(items: Placement[], dx: number, dy: number): Placement[] {
  return items.map((item) => {
    const target = custom(item.target)
      ? {
          ...item.target,
          box: [
            item.target.box[0] + dx,
            item.target.box[1] + dy,
            item.target.box[2],
            item.target.box[3],
          ] as Box,
        }
      : item.target;

    if (item.pointShape) {
      if (custom(item.target)) return { ...item, target };
      const [, , width, height] = target.box;
      const shift = (value: number, offset: number, span: number) =>
        span > 0 ? Math.max(0, Math.min(100, value + (offset * 100) / span)) : value;
      return {
        ...item,
        pointShape: {
          x: shift(item.pointShape.x, dx, width),
          y: shift(item.pointShape.y, dy, height),
        },
      };
    }

    const pts = (item.points ?? pathOf(item)).map(([x, y]): Point2D => [x + dx, y + dy]);
    const closed = item.points ? item.closed : closedPath(item);
    return { ...item, points: pts, closed, target, rotationBase: undefined };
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

  const dx = (dxPx * W) / video.width;
  const dy = (dyPx * H) / video.height;

  return {
    ...archive,
    box: [pos[0], pos[1], archive.box[2], archive.box[3]],
    project: { ...archive.project, items: shiftProjectItems(archive.project.items, dx, dy) },
  };
}

function resolveArchive(
  stored: Restored,
  scene: Scene,
  pos: [number, number] | undefined,
  video: Video,
) {
  if (stored.saved) {
    const recovered = recoverPosition(stored.archive, stored.saved, scene, video);
    stored.rolledBack = recovered !== stored.archive;
    stored.archive = recovered;
  }

  if (!stored.rolledBack) stored.archive = applyOverlayPosition(stored.archive, pos, video);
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

export async function restoreScene(
  address: string,
  scope: string,
  scene: Scene,
  outputs: Map<string, boolean>,
  archives: Map<string, Restored>,
  video: Video,
  positions?: Map<string, [number, number]>,
): Promise<Project | undefined> {
  const project: Project = { items: [], styles: {} };
  const prefix = prefixFor(scope, scene);
  const bindings = loadBindings(address, prefix);

  for (const input of outputs.keys()) {
    const stored = archives.get(input);
    if (!stored || stored.archive.scene !== scene.key) continue;

    resolveArchive(stored, scene, positions?.get(input), video);

    const { archive, binding } = stored;
    const first = archive.project.items[0];
    if (!first) continue;

    const key = prefix + batchKey(first);
    const current = bindings[key];
    if (hasNewerBinding(bindings, prefix, binding)) {
      // An older archive is not a confirmed baseline for replay or deletion.
      archives.delete(input);
      continue;
    }

    if (
      current?.id !== binding.id ||
      current.revision !== binding.revision ||
      current.inputName !== input ||
      current.pending
    )
      await saveBinding(address, key, binding, prefix);

    project.items.push(...archive.project.items);
    project.styles = { ...project.styles, ...archive.project.styles };
  }

  return project.items.length ? project : undefined;
}
