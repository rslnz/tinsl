import type { DecorationFormat } from "../decoration-format.js";
import type { Curves } from "../geometry/bezier.js";
import type { Corners } from "../geometry/corners.js";
import type { PointShape } from "../geometry/point-shape.js";
import type { RotationBase } from "../geometry/transform-path.js";
import type { Cutout } from "../widget/cutouts.js";
import type { AtmosphereLayer, DecorEffect, Point2D } from "../widget/schema.js";
import type { Dividers } from "../zones/dividers.js";
import { blank, H, screen, W } from "./geometry.js";
import { type Kind, kinds, needsArea, placementDefaults } from "./kinds.js";

export { isWeather, type Kind, kinds, needsArea, styleFor, supportsZones } from "./kinds.js";
export { blank, H, screen, W };

export const sides = ["Top", "Right", "Bottom", "Left"] as const;

export type Edge = "Around" | (typeof sides)[number];

export type Box = [number, number, number, number];

export type Source = {
  uid?: string;
  id: string;
  name: string;
  box: Box;
  z: number;
  shape?: "round" | "cut";
  input?: string;
  kind?: string;
};

export type Scene = { key: string; name: string; sources: Source[]; disabled?: string[] };

export type Insets = Record<Exclude<Edge, "Around">, number>;

export type Placement = {
  cutouts?: Cutout[];
  pointShape?: PointShape;
  id: string;
  name?: string;
  style: string;
  scene: number;
  target: Source;
  edge: Edge;
  level: number;
  layerAnchor?: string;
  contain?: boolean;
  hidden?: boolean;
  // A missing scene can return through OBS undo, even after a reload.
  missingScene?: string;
  missingVisibility?: { scene: boolean; source: boolean };
  suspended?: boolean;
  points?: Point2D[];
  rotation?: number;
  rotationBase?: RotationBase;
  lockRatio?: boolean;
  curves?: Curves;
  contour?: string;
  rounding?: number;
  corners?: Corners;
  aspect?: number;
  closed?: boolean;
  joinAnchor?: "start" | "end";
  savedClosed?: boolean;
  offset: number;
  insets?: Partial<Insets>;
};

export type Style = {
  dividers?: Dividers;
  kind: Kind;
  effect: DecorEffect;
  weather: AtmosphereLayer;
};

export type Project = DecorationFormat & {
  items: Placement[];
  styles: Record<string, Style>;
  hiddenScenes?: number[];
  hiddenSources?: string[];
};

export {
  hiddenFields,
  hiddenSourceKey,
  hiddenSourceScene,
  isItemHidden,
  pruneHidden,
  remapHidden,
  setSceneHidden,
  setSourceHidden,
  stripSceneHidden,
} from "./visibility.js";

export function defaultTarget(item: Placement, sources: readonly Source[]): string {
  if (item.target.id === "screen") return screen.id;
  if (["area", "path"].includes(item.target.id)) return "original";

  const same = sources.filter((src) => src.input && src.input === item.target.input);

  return same.length === 1 ? (same[0]?.id ?? "") : "";
}

export function foreground(sources: readonly Source[]): number {
  return (sources[0]?.z ?? 0) + 1;
}

export function requiresClosedShape(item: Placement, project: Project): boolean {
  return project.items.some((p) => {
    if (p.id !== item.id && (!item.contour || item.contour !== p.contour || item.scene !== p.scene))
      return false;
    const style = project.styles[p.style];
    return style && needsArea(style.kind);
  });
}

export function isEmptyShape(item: Placement): boolean {
  return !item.style;
}

export function place(
  kind: Kind,
  scene: number,
  target: Source,
  id: string,
  style = id,
  sources: readonly Source[] = [],
): Placement {
  return {
    id,
    style,
    scene,
    target,
    level: target.id === "screen" || custom(target) ? foreground(sources) : target.z + 1,
    edge: placementDefaults[kind].edge,
    offset: target.id === "screen" ? placementDefaults[kind].offset : 0,
  };
}

export {
  aspectOf,
  bounds,
  changeInset,
  closedPath,
  hit,
  insetLimit,
  insetRange,
  outline,
  pathOf,
  placementBox,
  placementInsets,
  sourceOutline,
  usesParticleInsets,
} from "./geometry.js";

export function custom(src: Source): boolean {
  return src.id === "area" || src.id === "path";
}

export function sourceName(src: Source, scene: number): string {
  if (src.id !== "screen") return src.name;

  return scene === blank ? "Entire canvas" : "Entire scene";
}

export function sourceKey(src: Source): string {
  return src.uid ?? src.id;
}

export function prepareSource(src: Source, items: Placement[]): Source {
  if (!custom(src) || src.uid) return src;

  const prefix = src.id === "area" ? "Area" : "Path";
  let index = 1;

  while (items.some((p) => p.target.name === `${prefix} ${index}`)) index++;

  return {
    ...src,
    uid: crypto.randomUUID(),
    name: `${prefix} ${index}`,
  };
}

function applyContour(item: Placement, delta: Partial<Placement>) {
  const next = { ...item };
  for (const key of [
    "pointShape",
    "points",
    "closed",
    "joinAnchor",
    "rounding",
    "corners",
    "aspect",
    "curves",
    "rotation",
    "rotationBase",
    "lockRatio",
  ] as const) {
    if (key in delta) Object.assign(next, { [key]: delta[key] });
  }

  return next;
}

export function changePlacement(
  items: Placement[],
  item: Placement,
  delta: Partial<Placement>,
): Placement[] {
  if (
    item.rotationBase &&
    !("rotationBase" in delta) &&
    ("points" in delta || "curves" in delta || "closed" in delta)
  )
    delta = { ...delta, rotationBase: undefined };

  const shared =
    custom(item.target) && delta.target && sourceKey(delta.target) === sourceKey(item.target);

  return items.map((p) => {
    if (p.id === item.id) return { ...p, ...delta };

    if (item.contour && p.contour === item.contour && p.scene === item.scene) {
      return applyContour(p, delta);
    }

    if (
      shared &&
      delta.target &&
      p.scene === item.scene &&
      sourceKey(p.target) === sourceKey(item.target)
    )
      return {
        ...applyContour(p, delta),
        target: delta.target,
      };

    return p;
  });
}

function matchingSiblings(
  items: Placement[],
  styles: Project["styles"],
  scene: number,
  target: Source,
  kind: Kind,
): Placement[] {
  const key = sourceKey(target);
  return items.filter(
    (p) => p.scene === scene && sourceKey(p.target) === key && styles[p.style]?.kind === kind,
  );
}

export function nextDecorationName(
  kind: Kind,
  items: Placement[],
  styles: Project["styles"],
  scene: number,
  target: Source,
): string | undefined {
  const siblings = matchingSiblings(items, styles, scene, target, kind);
  if (!siblings.length) return undefined;

  const base = kinds[kind];
  const used = new Set(siblings.map((p) => p.name?.trim() || base));
  for (let n = 2; ; n += 1) {
    const candidate = `${base} ${n}`;
    if (!used.has(candidate)) return candidate;
  }
}

export function decorationName(item: Placement, project: Project): string {
  const customName = item.name?.trim();
  if (customName) return customName;

  const kind = project.styles[item.style]?.kind ?? "lights";
  const index = matchingSiblings(
    project.items,
    project.styles,
    item.scene,
    item.target,
    kind,
  ).findIndex((p) => p.id === item.id);

  return index > 0 ? `${kinds[kind]} ${index + 1}` : kinds[kind];
}
