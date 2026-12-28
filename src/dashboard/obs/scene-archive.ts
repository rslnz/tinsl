import { UnsupportedDecorations, versioned } from "../../shared/decoration-format.js";
import type { Video } from "../../shared/geometry/obs-geometry.js";
import { isRecord } from "../../shared/index.js";
import { batchKey, type OutputBatch } from "../../shared/scene/output.js";
import { type Box, hiddenFields, type Project, type Scene } from "../../shared/scene/scene.js";
import { snapshotImages, unpackImages } from "../state/project-files.js";
import { projectImageIds } from "../state/project-images.js";
import {
  type Archive,
  appendProject,
  applyOverlayPosition,
  archiveDelta,
  archiveImages,
  hasNewerBinding,
  type ParsedArchive,
  parseArchive,
  preserveArchiveFields,
  recoverPosition,
} from "./archive-record.js";
import { type Binding, loadBindings, parseLiveUrl, saveBinding, widgetUrl } from "./bindings.js";
import { canCheckpoint, checkpoint, readCheckpoint } from "./checkpoint.js";
import type { ObsClient } from "./client.js";
import { requests, supportsArchive } from "./features.js";
import { type BrowserInput, verifyInput } from "./sources.js";
import type { ObsSession } from "./use-obs-connection.js";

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
  migrated?: boolean;
  binding: Binding;
  files: Set<string>;
  legacyState?: boolean;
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
  const project = versioned({
    items: batch.items,
    styles: batch.styles,
    ...hiddenFields(batch.hiddenScenes, batch.hiddenSources),
  });
  const archive = preserveArchiveFields(
    {
      version: 1,
      id: binding.id,
      revision: binding.revision,
      scene: scene.key,
      project,
      box,
    },
    previous?.archive,
  );

  if (moved && previous && (await canCheckpoint(session.client))) {
    await checkpoint(session.client, binding.id, archive);
    return { ...previous, archive, binding };
  }

  const files = projectImageIds(project);
  const record: Restored = { archive, binding, files };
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

  await verifyInput(client, inputName, binding, "OBS source changed.");

  await client.request("SetSourcePrivateSettings", {
    sourceName: inputName,
    sourceSettings: archiveDelta(archive, known, images ?? {}, previous?.legacyState),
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
    latest.archive.revision >= cached.archive.revision &&
    [...projectImageIds(latest.archive.project)].every((file) => cached.files.has(file))
  ) {
    return {
      ...latest,
      files: cached.files,
      legacyState: cached.legacyState,
      saved: cached.saved,
    };
  }

  const { sourceSettings } = await client.request("GetSourcePrivateSettings", {
    sourceName: input.name,
  });
  if (!isRecord(sourceSettings)) return;

  const header = sourceSettings.tinslState || sourceSettings.tinsl;
  const saved = parseArchive(header);
  if (typeof header === "string" && header && saved?.archive.id !== id) return;

  return resolveFiles(sourceSettings, saved, latest);
}

async function resolveFiles(
  sourceSettings: Record<string, unknown>,
  saved?: ParsedArchive,
  latest?: ParsedArchive,
) {
  const archive =
    latest && (!saved || latest.archive.revision >= saved.archive.revision) ? latest : saved;
  if (!archive) return;

  const restored = await recoverFiles(archive, sourceSettings);
  if (restored) return { ...restored, saved: archive === latest ? saved?.archive : undefined };

  if (saved && saved !== archive) {
    const fallback = await recoverFiles(saved, sourceSettings);
    if (fallback) return { ...fallback, fallback: true };
  }

  return;
}

async function recoverFiles(
  { archive, migrated }: ParsedArchive,
  settings: Record<string, unknown>,
) {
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

  return { archive, migrated, files, legacyState: Boolean(settings.tinslState) };
}

export async function discoverArchives(
  client: ObsClient,
  inputs: BrowserInput[],
  incompatible: Map<string, string>,
  cached?: Map<string, Restored>,
): Promise<Map<string, Restored>> {
  const archives = new Map<string, Restored>();
  if (!supportsArchive(await requests(client))) return archives;

  for (const input of inputs) {
    const live = parseLiveUrl(input.url);
    if (!live || inputs.filter((row) => row.url === input.url).length !== 1) continue;

    const binding: Binding = { ...live, inputName: input.name, revision: 0 };
    if (widgetUrl(binding) !== input.url) continue;

    let result: Awaited<ReturnType<typeof readSource>>;
    try {
      result = await readSource(client, input, live.id, cached?.get(input.name));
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

export function prefixFor(scope: string, scene: Scene): string {
  return `studio:${JSON.stringify([scope, scene.key])}:`;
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

    appendProject(project, archive.project);
  }

  return project.items.length ? project : undefined;
}
