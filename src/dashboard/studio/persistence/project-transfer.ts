import type { Video } from "../../../shared/geometry/obs-geometry.js";
import {
  custom,
  type Placement,
  type Project,
  type Scene,
  type Source,
  sourceKey,
} from "../../../shared/scene/scene.js";
import { syncProjectDividers } from "../../../shared/zones/dividers.js";
import { loadDocument } from "../obs/drafts.js";
import { mergePublished } from "../obs/merge-published.js";
import { reattach, reconcileDocument } from "../obs/reconcile.js";
import type { Session } from "../session.js";
import type { DocumentState } from "../use-history.js";
import type { Contents } from "./backup.js";
import { empty } from "./storage.js";
import {
  type LocalWidget,
  restoreWidget,
  type SavedWidget,
  selectionKey,
  serializeWidget,
} from "./widget-storage.js";

export function obsDocument(session: Session): DocumentState {
  const { video, obsHistory: history, obsScenes: scenes, scope, program } = session;
  const initial = { project: empty, scene: program, id: "" };
  if (!video || !scenes.length) return initial;

  const list = { scenes, scope, program, published: video.published, complete: video.complete };
  if (!history?.last) return loadDocument(session.obsDraftKey, initial, list);
  if (!history.scenes || history.scenes === scenes) return history.last;

  const merged = mergePublished(history.last, history.scenes, history.published, list);
  return reconcileDocument(merged, history.scenes, list);
}

function usedProject(items: Placement[], styles: Project["styles"]): Project {
  const used = new Set(items.map((item) => item.style));
  return {
    items,
    styles: Object.fromEntries(Object.entries(styles).filter(([key]) => used.has(key))),
  };
}

// Missing scenes have no catalog index. Give them a line in the file so they can be reassigned.
export function inventory(data: Contents): Contents {
  const scenes = [...data.scenes];
  const items = data.project.items.map((item) => {
    if (!item.missingScene) return item;
    const { missingScene, ...rest } = item;
    let scene = scenes.findIndex((s) => s.key === missingScene);
    if (scene < 0)
      scene = scenes.push({ key: missingScene, name: `Missing scene · ${missingScene}` }) - 1;
    return { ...rest, scene };
  });
  const used = new Set(items.map((item) => item.scene));
  return subset(
    { ...data, scenes, project: { items, styles: data.project.styles } },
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
  return {
    scenes,
    project: usedProject(items, data.project.styles),
    widgets: data.widgets?.filter((_, i) => widgetIds.has(i)),
  };
}

export interface SceneChoice {
  key: string;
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
  return { ...item, target: { ...target, id: match.id, uid: undefined } };
}

export function mergeScenes(
  base: Project,
  scenes: Scene[],
  incoming: Project,
  choices: SceneChoice[],
  video?: Video,
): Project {
  const imported = mapScenes(scenes, incoming, choices);
  const mapped = video ? syncProjectDividers(imported, video) : imported;
  return usedProject([...base.items, ...mapped.items], { ...base.styles, ...mapped.styles });
}

function mapScenes(scenes: Scene[], incoming: Project, choices: SceneChoice[]): Project {
  const items: Placement[] = [];
  const styles: Project["styles"] = {};
  const ids = new Map<string, string>();
  function fresh(id: string) {
    if (!id) return "";
    const next = ids.get(id) ?? crypto.randomUUID();
    ids.set(id, next);
    return next;
  }

  for (const old of incoming.items) {
    const choice = choices[old.scene];
    const index = scenes.findIndex((s) => s.key === choice?.key);
    const scene = scenes[index];
    if (!choice || !scene) throw Error("Choose a destination scene.");
    const next = redirect(old, scene, choice);
    const style = fresh(old.style);
    const source = incoming.styles[old.style];
    if (style && source) styles[style] = source;

    if (custom(next.target) && !next.target.input)
      next.target = { ...next.target, uid: fresh(sourceKey(next.target)) };
    const layerAnchor = old.layerAnchor && (choice.sources.get(old.layerAnchor) ?? old.layerAnchor);
    items.push(
      reattach(
        {
          ...next,
          scene: index,
          id: fresh(old.id),
          contour: old.contour && fresh(old.contour),
          style,
          layerAnchor,
        },
        scene,
      ),
    );
  }

  return usedProject(items, styles);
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
