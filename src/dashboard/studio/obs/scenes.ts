import { dimensions, sourceBox, type Video } from "../../../shared/geometry/obs-geometry.js";
import { isRecord } from "../../../shared/index.js";
import type { Box, Project, Scene, Source } from "../../../shared/scene/scene.js";
import { appendProject, applyOverlayPosition } from "../../obs/archive-record.js";
import { loadBindings, refreshBindings, saveBinding, widgetUrl } from "../../obs/bindings.js";
import type { ObsClient } from "../../obs/client.js";
import { readVersion } from "../../obs/coordination.js";
import { requests, supportsArchive } from "../../obs/features.js";
import { discoverArchives, type Restored, restoreScene } from "../../obs/scene-archive.js";
import {
  isLiveInput,
  itemsIn,
  listBrowserInputs,
  sceneNamesInDisplayOrder,
} from "../../obs/sources.js";
import type { ObsSession } from "../../obs/use-obs-connection.js";
import { empty } from "../persistence/storage.js";

export interface Catalog extends Video {
  scope: string;
  group: string;
  version: string;
  entries: Scene[];
  program: string;
  published: Map<string, Project>;
  complete: Set<string>;
  archives: Map<string, Restored>;
  canArchive: boolean;
  incompatible?: Map<string, string>;
  outputItems: Map<string, Map<string, boolean>>;
  previews: Map<string, Frame>;
}

interface Frame {
  url: string;
  crop: Box;
  flipX: boolean;
  flipY: boolean;
  rotation: number;
  width: number;
  height: number;
}

function num(value: unknown, fallback = 0) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function itemKey(row: Record<string, unknown>) {
  return JSON.stringify([row.sceneItemId, row.sourceUuid ?? row.sourceName]);
}

export function isPlainTransform(t: Record<string, unknown>): boolean {
  return (
    t.alignment === 5 &&
    (t.boundsType === undefined || t.boundsType === "OBS_BOUNDS_NONE") &&
    (t.scaleX ?? 1) === 1 &&
    (t.scaleY ?? 1) === 1 &&
    !t.rotation &&
    !t.cropLeft &&
    !t.cropTop &&
    !t.cropRight &&
    !t.cropBottom
  );
}

interface PreviewTarget {
  frames: Map<string, Frame>;
  sceneName: string;
}

function extract(row: unknown, video: Video, preview?: PreviewTarget): Source[] {
  if (
    !isRecord(row) ||
    typeof row.sourceName !== "string" ||
    typeof row.sceneItemId !== "number" ||
    row.sceneItemEnabled === false ||
    !isRecord(row.sceneItemTransform)
  )
    return [];

  const t = row.sceneItemTransform;
  const box = sourceBox(t, video);
  if (!box) return [];

  const name = row.sourceName;
  const id = itemKey(row);

  if (preview) preview.frames.set(JSON.stringify([preview.sceneName, id]), frameFor(t, video));

  return [{ name, input: name, id, box, z: 0, kind: String(row.inputKind ?? "") }];
}

function frameFor(t: Record<string, unknown>, video: Video): Frame {
  const sw = num(t.sourceWidth, 1) || 1;
  const sh = num(t.sourceHeight, 1) || 1;

  const crop: Box = [
    num(t.cropLeft) / sw,
    num(t.cropTop) / sh,
    num(t.cropRight) / sw,
    num(t.cropBottom) / sh,
  ];

  const [width, height] = dimensions(t);

  return {
    url: "",
    crop,
    width: width / video.width,
    height: height / video.height,
    rotation: num(t.rotation),
    flipX: num(t.scaleX, 1) < 0,
    flipY: num(t.scaleY, 1) < 0,
  };
}

function sameFrame(a: Frame | undefined, b: Frame | undefined): boolean {
  if (!a || !b) return false;
  return (
    a.width === b.width &&
    a.height === b.height &&
    a.rotation === b.rotation &&
    a.flipX === b.flipX &&
    a.flipY === b.flipY &&
    a.crop.every((value, i) => value === b.crop[i])
  );
}

export function sceneKey(scenes: unknown, name: string): string | undefined {
  if (!Array.isArray(scenes)) return;

  const entry = scenes.find((row: unknown) => isRecord(row) && row.sceneName === name);
  if (isRecord(entry)) return String(entry.sceneUuid ?? name);
}

export function sourcesIn(
  rows: Record<string, unknown>[],
  video: Video,
  owned: ReadonlySet<string>,
  preview?: PreviewTarget,
): Source[] {
  const sources = rows
    .filter((row) => !owned.has(String(row.sourceName)))
    .flatMap((row) => extract(row, video, preview));

  sources.forEach((src, i) => {
    src.z = i * 2;
  });

  return sources.reverse();
}

export function sameSources(current: Source[], expected: Source[]): boolean {
  if (current.length !== expected.length) return false;

  return current.every((source, index) => {
    const other = expected[index];

    return (
      source.id === other?.id &&
      source.input === other.input &&
      source.box.every((value, i) => value === other.box[i])
    );
  });
}

export async function readVideo(client: ObsClient): Promise<Video> {
  const { baseWidth, baseHeight } = await client.request("GetVideoSettings");
  const width = num(baseWidth);
  const height = num(baseHeight);

  if (width <= 0 || height <= 0) throw Error("OBS did not return its canvas size.");

  return { width, height };
}

export async function collection(client: ObsClient) {
  const r = await client.request("GetSceneCollectionList");

  if (typeof r.currentSceneCollectionName !== "string")
    throw Error("Unable to identify the OBS scene collection.");

  return r.currentSceneCollectionName;
}

async function studioInputs(session: ObsSession, cached?: Catalog) {
  await refreshBindings(session.address);
  const bindings = Object.entries(loadBindings(session.address, "studio:"));

  const owned = new Set<string>();
  const inputs = await listBrowserInputs(session.client);
  const incompatible = new Map<string, string>();
  const archives = await discoverArchives(session.client, inputs, incompatible, cached?.archives);

  const known = new Set(bindings.map(([, binding]) => binding.inputName));
  for (const input of inputs) {
    if (isLiveInput(input) || (!input.url && known.has(input.name))) owned.add(input.name);
  }

  for (const [key, binding] of bindings) {
    const url = widgetUrl(binding);
    const matches = inputs.filter((input) => input.url === url);

    for (const input of matches) owned.add(input.name);

    const input = matches[0];
    if (matches.length === 1 && input && binding.inputName !== input.name)
      await saveBinding(session.address, key, { ...binding, inputName: input.name });
  }

  return { owned, archives, incompatible };
}

function overlayPosition(row: Record<string, unknown>): [number, number] | undefined {
  const t = row.sceneItemTransform;
  if (!isRecord(t) || typeof t.positionX !== "number" || typeof t.positionY !== "number") return;
  if (!isPlainTransform(t)) return;

  return [Math.round(t.positionX), Math.round(t.positionY)];
}

function overlayPositions(rows: Record<string, unknown>[], owned: Set<string>) {
  const positions = new Map<string, [number, number]>();

  for (const row of rows) {
    const input = String(row.sourceName);
    if (!owned.has(input)) continue;

    const pos = overlayPosition(row);
    if (pos) positions.set(input, pos);
  }

  return positions;
}

function ownedOutputs(rows: Record<string, unknown>[], owned: Set<string>) {
  const outputs = new Map<string, boolean>();

  for (const row of rows) {
    const input = String(row.sourceName);
    if (owned.has(input)) outputs.set(input, row.sceneItemEnabled !== false);
  }

  return outputs;
}

async function loadSceneEntry({
  client,
  address,
  scope,
  name,
  key,
  video,
  owned,
  archives,
  previews,
}: {
  client: ObsClient;
  address: string;
  scope: string;
  name: string;
  key: string;
  video: Video;
  owned: Set<string>;
  archives: Map<string, Restored>;
  previews: Map<string, Frame>;
}) {
  const rows = await itemsIn(client, name);
  const outputs = ownedOutputs(rows, owned);

  const sources = sourcesIn(rows, video, owned, { frames: previews, sceneName: name });
  const disabled = rows.filter((row) => row.sceneItemEnabled === false).map(itemKey);
  const entry: Scene = { name, key, sources, disabled };

  const positions = overlayPositions(rows, owned);
  const project = await restoreScene(address, scope, entry, outputs, archives, video, positions);
  const allKnown = [...outputs.keys()].every((input) => archives.get(input)?.archive.scene === key);

  return { entry, outputs, project, allKnown };
}

export async function loadCatalog(session: ObsSession, cached?: Catalog): Promise<Catalog> {
  const { client, address } = session;

  const group = await collection(client);
  const version = await readVersion(client, group);
  const [result, video, { owned, archives, incompatible }] = await Promise.all([
    client.request("GetSceneList"),
    readVideo(client),
    studioInputs(session, group === cached?.group ? cached : undefined),
  ]);

  const names = sceneNamesInDisplayOrder(result.scenes);
  if (!names.length) throw Error("Create a scene in OBS and reconnect.");

  const scope = JSON.stringify([address, group]);
  const published = new Map<string, Project>();
  const complete = new Set<string>();
  const entries: Scene[] = [];
  const outputItems = new Map<string, Map<string, boolean>>();
  const previews = new Map<string, Frame>();

  for (const name of names) {
    const key = sceneKey(result.scenes, name) ?? name;
    const loaded = await loadSceneEntry({
      client,
      address,
      scope,
      name,
      key,
      video,
      owned,
      archives,
      previews,
    });

    outputItems.set(name, loaded.outputs);
    if (loaded.allKnown) complete.add(key);
    if (loaded.project || loaded.allKnown) published.set(key, loaded.project ?? empty);
    entries.push(loaded.entry);
  }

  if ((await collection(client)) !== group)
    throw Error("OBS changed scene collections. Reconnect.");

  return {
    ...video,
    incompatible,
    canArchive: supportsArchive(await requests(client)),
    scope,
    version,
    group,
    published,
    complete,
    archives,
    entries,
    outputItems,
    previews,
    program: String(result.currentProgramSceneName ?? names[0]),
  };
}

function movedOverlays(catalog: Catalog, entry: Scene, positions: Map<string, [number, number]>) {
  let changed = false;
  const archives = new Map(catalog.archives);
  const project: Project = { items: [], styles: {} };

  for (const input of catalog.outputItems.get(entry.name)?.keys() ?? []) {
    const stored = archives.get(input);
    if (!stored || stored.archive.scene !== entry.key) continue;

    const next = applyOverlayPosition(stored.archive, positions.get(input), catalog);
    if (next !== stored.archive) {
      changed = true;
      archives.set(input, { ...stored, archive: next });
    }

    appendProject(project, next.project);
  }

  if (!changed) return;

  const published = new Map(catalog.published);
  published.set(entry.key, project);

  return { archives, published };
}

export async function updateTransforms(
  client: ObsClient,
  catalog: Catalog,
  name: string,
): Promise<Catalog> {
  const entry = catalog.entries.find((scene) => scene.name === name);
  if (!entry) return catalog;

  const rows = await itemsIn(client, name);
  const previews = new Map(catalog.previews);
  const owned = new Set(catalog.outputItems.get(name)?.keys());
  const sources = sourcesIn(rows, catalog, owned, { frames: previews, sceneName: name });
  const overlays = movedOverlays(catalog, entry, overlayPositions(rows, owned));

  if (
    !overlays &&
    sameSources(sources, entry.sources) &&
    sources.every((source) => {
      const key = JSON.stringify([name, source.id]);
      return sameFrame(catalog.previews.get(key), previews.get(key));
    })
  )
    return catalog;

  const entries = catalog.entries.map((scene) => (scene === entry ? { ...scene, sources } : scene));

  return { ...catalog, entries, previews, ...overlays };
}
