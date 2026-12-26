import type { Placement, Project, Source } from "./scene.js";

type HiddenState = Pick<Project, "hiddenScenes" | "hiddenSources">;

export function hiddenSourceKey(scene: number, target: Pick<Source, "id" | "uid">): string {
  return `${scene}:${target.uid ?? target.id}`;
}

export function hiddenSourceScene(entry: string): number | undefined {
  const sep = entry.indexOf(":");
  if (sep <= 0 || sep + 1 >= entry.length) return undefined;
  const raw = entry.slice(0, sep);
  if (!/^(0|[1-9]\d*)$/.test(raw)) return undefined;
  const scene = Number(raw);
  return Number.isSafeInteger(scene) ? scene : undefined;
}

export function isValidHiddenSource(entry: unknown): boolean {
  return typeof entry === "string" && hiddenSourceScene(entry) !== undefined;
}

export function hiddenFields(
  hiddenScenes?: readonly number[],
  hiddenSources?: readonly string[],
): HiddenState {
  const scenes = hiddenScenes?.length ? [...new Set(hiddenScenes)] : undefined;
  const sources = hiddenSources?.length ? [...new Set(hiddenSources)] : undefined;
  return {
    ...(scenes ? { hiddenScenes: scenes } : {}),
    ...(sources ? { hiddenSources: sources } : {}),
  };
}

export function mergeHidden(parts: readonly HiddenState[]): HiddenState {
  return hiddenFields(
    parts.flatMap((p) => p.hiddenScenes ?? []),
    parts.flatMap((p) => p.hiddenSources ?? []),
  );
}

function groupVisibility(item: Placement, project: HiddenState) {
  return {
    scene: Boolean(project.hiddenScenes?.includes(item.scene)),
    source: Boolean(project.hiddenSources?.includes(hiddenSourceKey(item.scene, item.target))),
  };
}

// An absent scene has no catalog index. Its placements carry the UUID and
// both group switches independently of each decoration's own visibility.
export function missingPlacement(item: Placement, key: string, project: HiddenState): Placement {
  if (item.missingScene === key) return item;
  const visibility = groupVisibility(item, project);
  const missing: Placement = { ...item, scene: -1, missingScene: key };
  if (visibility.scene || visibility.source) missing.missingVisibility = visibility;
  return missing;
}

export function restoreMissing(project: Project): Project {
  if (!project.items.some((item) => item.missingScene && item.scene >= 0)) return project;
  const scenes = new Set(project.hiddenScenes);
  const sources = new Set(project.hiddenSources);
  const items = project.items.map((item) => {
    if (!item.missingScene || item.scene < 0) return item;
    const { missingScene: _key, missingVisibility, ...rest } = item;
    if (missingVisibility?.scene) scenes.add(item.scene);
    if (missingVisibility?.source) sources.add(hiddenSourceKey(item.scene, item.target));
    return rest;
  });
  return { ...project, items, ...hiddenFields([...scenes], [...sources]) };
}

type PlacementMove = { from: Placement; to: Placement };
type VisibilityMode = "replace" | "add" | { recoverInto: Project };

// A switch can follow a source only if every decoration at the destination
// agrees. A recovered batch must not change a pre-existing local switch.
export function transferVisibility(
  incoming: HiddenState,
  moves: PlacementMove[],
  mode: VisibilityMode,
): HiddenState & { items: Placement[] } {
  const local = typeof mode === "object" ? mode.recoverInto : undefined;
  const locked = new Set(local?.items.map((p) => hiddenSourceKey(p.scene, p.target)));
  const scenes = new Set<number>();
  const sources = new Set<string>();
  const entries = moves.map(({ from, to }) => {
    const hidden = groupVisibility(from, incoming);
    const key = hiddenSourceKey(to.scene, to.target);
    if (hidden.scene && mode === "replace") scenes.add(to.scene);
    if (!hidden.source) locked.add(key);
    else if (mode !== "add") sources.add(key);
    return { to, key, hidden };
  });
  for (const key of locked) sources.delete(key);

  const items = entries.map(({ to, key, hidden }) => {
    const scene = hidden.scene && !scenes.has(to.scene) && !local?.hiddenScenes?.includes(to.scene);
    const source = hidden.source && !sources.has(key) && !local?.hiddenSources?.includes(key);
    if (!scene && !source) return to;
    return { ...to, hidden: true, ...(to.suspended ? { suspended: false } : {}) };
  });
  return { items, ...hiddenFields([...scenes], [...sources]) };
}

export function remapHidden(
  project: HiddenState,
  mapScene: (scene: number) => number | undefined,
): HiddenState {
  const scenes = new Set<number>();
  for (const scene of project.hiddenScenes ?? []) {
    const mapped = mapScene(scene);
    if (mapped !== undefined) scenes.add(mapped);
  }

  const sources = new Set<string>();
  for (const entry of project.hiddenSources ?? []) {
    const scene = hiddenSourceScene(entry);
    const mapped = scene !== undefined ? mapScene(scene) : undefined;
    if (mapped !== undefined) sources.add(`${mapped}:${entry.slice(entry.indexOf(":") + 1)}`);
  }

  return hiddenFields([...scenes], [...sources]);
}

export function stripSceneHidden(
  project: HiddenState,
  drop: ReadonlySet<number>,
  keep?: { scenes?: ReadonlySet<number>; sources?: ReadonlySet<string> },
): HiddenState {
  return hiddenFields(
    project.hiddenScenes?.filter((id) => !drop.has(id) || Boolean(keep?.scenes?.has(id))),
    project.hiddenSources?.filter((entry) => {
      const id = hiddenSourceScene(entry);
      return id === undefined || !drop.has(id) || Boolean(keep?.sources?.has(entry));
    }),
  );
}

export function pruneHidden(project: Project): Project {
  if (!project.hiddenScenes?.length && !project.hiddenSources?.length) return project;

  const activeScenes = new Set<number>();
  const activeSources = new Set<string>();
  for (const item of project.items) {
    if (!item.style) continue;
    activeScenes.add(item.scene);
    activeSources.add(hiddenSourceKey(item.scene, item.target));
  }

  const hiddenScenes = project.hiddenScenes?.filter((s) => activeScenes.has(s));
  const hiddenSources = project.hiddenSources?.filter((k) => activeSources.has(k));
  if (
    hiddenScenes?.length === project.hiddenScenes?.length &&
    hiddenSources?.length === project.hiddenSources?.length
  )
    return project;

  const { hiddenScenes: _s, hiddenSources: _k, ...rest } = project;
  return { ...rest, ...hiddenFields(hiddenScenes, hiddenSources) };
}

export function isItemHidden(item: Placement, project: HiddenState): boolean {
  return Boolean(
    item.hidden ||
      project.hiddenScenes?.includes(item.scene) ||
      project.hiddenSources?.includes(hiddenSourceKey(item.scene, item.target)),
  );
}

function toggleEntry<T>(
  list: readonly T[] | undefined,
  value: T,
  active: boolean,
): T[] | undefined {
  const prev = list ?? [];
  const next = active ? [...new Set([...prev, value])] : prev.filter((item) => item !== value);
  return next.length ? next : undefined;
}

export function setSceneHidden(project: Project, scene: number, hidden: boolean): Project {
  return { ...project, hiddenScenes: toggleEntry(project.hiddenScenes, scene, hidden) };
}

export function setSourceHidden(
  project: Project,
  scene: number,
  target: Pick<Source, "id" | "uid">,
  hidden: boolean,
): Project {
  const key = hiddenSourceKey(scene, target);
  return { ...project, hiddenSources: toggleEntry(project.hiddenSources, key, hidden) };
}
