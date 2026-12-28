import { versioned } from "../../../shared/decoration-format.js";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import {
  custom,
  type Placement,
  type Project,
  projectMetadata,
  remapHidden,
  type Scene,
  type Source,
  sourceKey,
} from "../../../shared/scene/scene.js";
import { isSceneProject } from "../../../shared/scene/validation.js";
import {
  mergeHidden,
  restoreMissing,
  transferVisibility,
} from "../../../shared/scene/visibility.js";
import { syncProjectDividers } from "../../../shared/zones/dividers.js";
import { loadDocument } from "../obs/drafts.js";
import { mergePublished } from "../obs/merge-published.js";
import { reattach, reconcileDocument } from "../obs/reconcile.js";
import type { Session } from "../session.js";
import type { DocumentState } from "../use-history.js";
import type { Backup, Contents } from "./backup.js";
import { empty } from "./storage.js";
import {
  type LocalWidget,
  restoreWidget,
  type SavedWidget,
  selectionKey,
  serializeWidget,
} from "./widget-storage.js";

export type ObsWorkspace = Pick<
  Session,
  "video" | "obsHistory" | "obsScenes" | "scope" | "program" | "obsDraftKey"
>;

export function obsDocument(session: ObsWorkspace): DocumentState {
  const { video, obsHistory: history, obsScenes: scenes, scope, program } = session;
  const initial = { project: empty, scene: program, id: "" };
  if (!video || !scenes.length) return initial;

  const list = {
    scenes,
    scope,
    program,
    video,
    published: video.published,
    complete: video.complete,
  };
  if (!history?.last) return loadDocument(session.obsDraftKey, initial, list);
  if (!history.scenes || history.scenes === scenes) return history.last;

  const merged = mergePublished(history.last, history.scenes, history.published, list);
  return reconcileDocument(merged, history.scenes, list);
}

export function obsProject(
  session: ObsWorkspace & Pick<Session, "screen">,
  activeProject?: Project,
): Project {
  return activeProject && session.screen === "obs" ? activeProject : obsDocument(session).project;
}

export function hasSceneContent(project: Project): boolean {
  return project.items.length > 0;
}

function usedProject(project: Project): Project {
  const used = new Set(project.items.map((item) => item.style));
  return {
    ...project,
    styles: Object.fromEntries(Object.entries(project.styles).filter(([key]) => used.has(key))),
  };
}

// Missing scenes have no catalog index. Give them a line in the file so they can be reassigned.
export function inventory(data: Contents): Contents {
  const scenes = [...data.scenes];
  const items = data.project.items.map((item) => {
    if (!item.missingScene) return item;

    const { missingScene } = item;
    let scene = scenes.findIndex((s) => s.key === missingScene);
    if (scene < 0)
      scene = scenes.push({ key: missingScene, name: `Missing scene · ${missingScene}` }) - 1;

    return { ...item, scene };
  });

  const used = new Set(items.map((item) => item.scene));
  return subset(
    { ...data, scenes, project: restoreMissing({ ...data.project, items }) },
    used,
    new Set(data.widgets?.keys()),
  );
}

export function subset(data: Contents, sceneIds: Set<number>, widgetIds: Set<number>): Contents {
  const indices = new Map<number, number>();
  const scenes = data.scenes.filter((_, i) => {
    if (!sceneIds.has(i)) return false;
    indices.set(i, indices.size);
    return true;
  });

  const items = data.project.items.flatMap((item) => {
    const scene = indices.get(item.scene);
    return scene === undefined ? [] : [{ ...item, scene }];
  });

  const { version: _version, images: _images, ...contents }: Partial<Backup> = data;
  return {
    ...contents,
    scenes,
    project: usedProject({
      ...projectMetadata(data.project),
      items,
      styles: data.project.styles,
      ...remapHidden(data.project, (scene) => indices.get(scene)),
    }),
    widgets: data.widgets?.filter((_, i) => widgetIds.has(i)),
  };
}

export interface SceneChoice {
  key: string;
  origin?: string;
  sources: Map<string, string>;
}

export function inputs(project: Project, index: number): Source[] {
  const sources = new Map<string, Source>();
  for (const item of project.items) {
    if (item.scene === index && item.target.input) sources.set(sourceKey(item.target), item.target);
  }

  return [...sources.values()];
}

export function matchSource(target: Source, scene: Scene, choice: SceneChoice): Source | undefined {
  const id = choice.sources.get(sourceKey(target));
  if (id) return scene.sources.find((src) => src.id === id);
  const exact = scene.sources.find((src) => src.id === sourceKey(target));
  if (exact) return exact;
  const matches = scene.sources.filter((src) => src.input === target.input);
  return matches.length === 1 ? matches[0] : undefined;
}

function redirect(item: Placement, scene: Scene, choice: SceneChoice): Placement {
  const target = item.target;
  if (!target.input) return { ...item };

  const match = matchSource(target, scene, choice);
  if (!match) throw Error("Choose a source for each decoration.");
  if (choice.origin === scene.key && match.id === sourceKey(target))
    return { ...item, target: { ...target, id: match.id, uid: undefined } };

  // Only remapping needs the old source geometry.
  const { name, input, z, box, shape } = target;
  return { ...item, target: { id: match.id, name, input, z, box, shape } };
}

export function mergeScenes(
  base: Project,
  scenes: Scene[],
  incoming: Project,
  choices: SceneChoice[],
  video?: Video,
  preserveHiddenFlags = true,
): Project {
  const imported = mapScenes(scenes, incoming, choices, preserveHiddenFlags, video);
  const mapped = video ? syncProjectDividers(imported, video) : imported;

  const metadata = projectMetadata(base);
  const keepLocal =
    base.items.length || Object.keys(metadata).some((key) => key !== "schemaVersion");

  const merged = usedProject({
    ...(keepLocal ? metadata : projectMetadata(incoming)),
    items: [...base.items, ...mapped.items],
    styles: { ...base.styles, ...mapped.styles },
    ...mergeHidden([base, mapped]),
  });

  const project = versioned(merged);
  if (!isSceneProject(project)) throw Error("Invalid scene geometry after import.");
  return project;
}

function mapLayerAnchor(
  old: Placement,
  next: Placement,
  incoming: Project,
  scene: Scene,
  choice: SceneChoice,
) {
  if (!old.layerAnchor) return undefined;

  const manual = choice.sources.get(old.layerAnchor);
  if (manual) return manual;
  if (old.layerAnchor === sourceKey(old.target)) return next.target.id;

  const anchorSource = incoming.items.find(
    (item) => item.scene === old.scene && sourceKey(item.target) === old.layerAnchor,
  )?.target;
  return (anchorSource && matchSource(anchorSource, scene, choice)?.id) ?? old.layerAnchor;
}

interface ImportContext {
  video?: Video;
  incoming: Project;
  styles: Project["styles"];
  fresh: (id: string) => string;
}

function mapImportedItem(
  old: Placement,
  target: { scene: Scene; index: number; choice: SceneChoice },
  ctx: ImportContext,
): Placement {
  const { scene, index, choice } = target;
  const { incoming, styles, fresh } = ctx;
  const next = redirect(old, scene, choice);

  const style = fresh(old.style);
  const source = incoming.styles[old.style];
  if (style && source) styles[style] = source;

  if (custom(next.target) && !next.target.input)
    next.target = { ...next.target, uid: fresh(sourceKey(next.target)) };

  return reattach(
    {
      ...next,
      scene: index,
      id: fresh(old.id),
      contour: old.contour && fresh(old.contour),
      style,
      layerAnchor: mapLayerAnchor(old, next, incoming, scene, choice),
    },
    scene,
    { video: ctx.video, kind: source?.kind },
  );
}

function mapScenes(
  scenes: Scene[],
  incoming: Project,
  choices: SceneChoice[],
  preserveHiddenFlags = true,
  video?: Video,
): Project {
  const moves: { from: Placement; to: Placement }[] = [];
  const styles: Project["styles"] = {};
  const ids = new Map<string, string>();

  function fresh(id: string) {
    if (!id) return "";
    const next = ids.get(id) ?? crypto.randomUUID();
    ids.set(id, next);
    return next;
  }

  const ctx: ImportContext = { incoming, styles, fresh, video };
  const sceneIndex = new Map(scenes.map((scene, index) => [scene.key, index]));

  for (const old of incoming.items) {
    const choice = choices[old.scene];
    const index = choice ? sceneIndex.get(choice.key) : undefined;
    const scene = index === undefined ? undefined : scenes[index];
    if (!choice || index === undefined || !scene) throw Error("Choose a destination scene.");

    moves.push({ from: old, to: mapImportedItem(old, { scene, index, choice }, ctx) });
  }

  return {
    styles,
    ...transferVisibility(incoming, moves, preserveHiddenFlags ? "replace" : "add"),
  };
}

export function planWidgets(
  current: LocalWidget[],
  saved: SavedWidget[],
  changes: Map<string, unknown>,
  reserved: { name: string }[] = [],
) {
  const entries = [...current];
  const names = new Set([...current, ...reserved].map((e) => e.name));
  let selected = -1;
  saved.forEach((widget, i) => {
    const index = entries.length;
    let name = widget.name;
    let suffix = 2;
    while (names.has(name)) name = `${widget.name} (${suffix++})`;
    names.add(name);
    const restored = restoreWidget({ ...widget, name, created: Date.now() + i });
    entries.push(restored);
    changes.set(restored.file.key, serializeWidget(restored));
    if (selected < 0) selected = index;
  });

  if (selected >= 0) changes.set(selectionKey, entries[selected]?.file.key);
  return { entries, selected };
}
