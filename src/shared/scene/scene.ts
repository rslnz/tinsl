import { roundedPath } from "../geometry/contour.js";
import { type PointShape, pointPosition } from "../geometry/point-shape.js";
import {
  type AtmosphereLayer,
  createAtmosphereLayer,
  createEffect,
  type DecorEffect,
  type Point2D,
} from "../widget/schema.js";
import type { TextureCutout } from "../widget/textures.js";
import type { Dividers } from "../zones/dividers.js";

export const W = 1280,
  H = 720;

export const kinds = {
  lights: "Lights",
  neon: "Neon",
  tinsel: "Tinsel",
  cap: "Snow cap",
  icicles: "Icicles",
  snow: "Particles",
  lighting: "Lighting",
  textures: "Textures",
};

export type Kind = keyof typeof kinds;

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
  cutouts?: TextureCutout[];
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
  suspended?: boolean;
  points?: Point2D[];
  rotation?: number;
  rotationBase?: import("../geometry/transform-path.js").RotationBase;
  lockRatio?: boolean;
  curves?: import("../geometry/bezier.js").Curves;
  contour?: string;
  rounding?: number;
  corners?: import("../geometry/corners.js").Corners;
  aspect?: number;
  closed?: boolean;
  joinAnchor?: "start" | "end";
  savedPath?: Point2D[];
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

export type Project = { items: Placement[]; styles: Record<string, Style> };

export const screen: Source = { id: "screen", name: "Entire screen", box: [0, 0, W, H], z: 0 };

export const blank = -2;

export function defaultTarget(item: Placement, sources: readonly Source[]): string {
  if (item.target.id === "screen") return screen.id;
  if (["area", "path"].includes(item.target.id)) return "original";

  const same = sources.filter((src) => src.input && src.input === item.target.input);

  return same.length === 1 ? (same[0]?.id ?? "") : "";
}

export function foreground(sources: readonly Source[]): number {
  return (sources[0]?.z ?? 0) + 1;
}

export function needsArea(kind: Kind): boolean {
  return kind === "textures" || isWeather(kind);
}

export function requiresClosedShape(item: Placement, project: Project): boolean {
  return project.items.some((p) => {
    if (p.id !== item.id && (!item.contour || item.contour !== p.contour || item.scene !== p.scene))
      return false;
    const style = project.styles[p.style];
    return style && needsArea(style.kind);
  });
}

export function supportsZones(
  style: Style | undefined,
): style is Style & { kind: "lights" | "lighting" } {
  return style?.kind === "lights" || style?.kind === "lighting";
}

export function isWeather(kind: Kind) {
  return kind === "snow";
}

export function isEmptyShape(item: Placement): boolean {
  return !item.style;
}

export function styleFor(kind: Kind): Style {
  const effect = createEffect(kind === "lights" || isWeather(kind) ? "garland" : kind);

  const weather = {
    ...createAtmosphereLayer("particles"),
    flakeShapes: ["dot", "snowflake"],
    size: 11,
    density: 140,
    speed: 38,
    wind: 12,
    gusts: 15,
    swirl: 12,
    sway: 65,
    spin: 22,
    glow: 20,
    opacity: 85,
    jitter: 72,
    colors: ["#ffffff", "#e8f2fc", "#cfe2f5"],
  };

  if (kind === "lights")
    Object.assign(effect, {
      size: 24,
      spacing: 48,
      glow: 60,
      wireColor: "#634431",
      sag: 0,
      blinkMode: "wave",
      cycles: 24,
      depth: 70,
      colors: ["#ffbd57", "#ffe8ac", "#ff8155"],
      bulbShapes: ["classic", "round"],
    });

  if (kind === "tinsel")
    Object.assign(effect, {
      size: 28,
      colors: ["#338768", "#a4d599", "#efcf74"],
      sag: 0,
      sparkle: 40,
    });

  if (kind === "cap") Object.assign(effect, { size: 24, colors: ["#f5fbff"] });
  if (kind === "icicles")
    Object.assign(effect, { size: 60, itemCount: 24, sparkle: 40, colors: ["#bde9ff"] });

  return { effect, weather, kind };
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
    edge: kind === "cap" || kind === "icicles" || kind === "snow" ? "Top" : "Around",
    offset: target.id === "screen" && !needsArea(kind) && kind !== "lighting" ? 24 : 0,
  };
}

export function bounds(points: Point2D[]): Box {
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);

  const x = Math.min(...xs),
    y = Math.min(...ys);

  return [x, y, Math.max(...xs) - x, Math.max(...ys) - y];
}

export function insetLimit(size: number): number {
  return Math.max(0, Math.min(80, Math.floor(size / 2) - 2));
}

export function changeInset(
  item: Placement,
  side: keyof Insets,
  value?: number,
): Partial<Insets> | undefined {
  const next = { ...item.insets };

  if (value === undefined || value === item.offset) delete next[side];
  else next[side] = value;

  return Object.keys(next).length ? next : undefined;
}

export function usesParticleInsets(item: Placement, kind: Kind | undefined): boolean {
  // Older versions could save a two-point edge while fitting particles. It cannot clip an area.
  return kind === "snow" && (item.points?.length ?? 0) < 3;
}

export function insetRange(item: Placement) {
  const [, , w, h] = item.target.box;
  const entireScene = item.scene !== blank && item.target.id === screen.id;
  const min = item.contain || entireScene ? 0 : -40;
  const max = insetLimit(Math.min(w, h));
  // Limit the displayed and rendered value without losing the stored offset on a toggle.
  return { min, max, value: Math.max(min, Math.min(max, item.offset)) };
}

export function placementInsets(item: Placement): Insets {
  const [, , w, h] = item.target.box;
  const { min, value: uniform } = insetRange(item);
  const horizontal = insetLimit(w),
    vertical = insetLimit(h);

  return {
    Top: Math.max(min, Math.min(vertical, item.insets?.Top ?? uniform)),
    Right: Math.max(min, Math.min(horizontal, item.insets?.Right ?? uniform)),
    Bottom: Math.max(min, Math.min(vertical, item.insets?.Bottom ?? uniform)),
    Left: Math.max(min, Math.min(horizontal, item.insets?.Left ?? uniform)),
  };
}

export function placementBox(item: Placement): Box {
  const [x, y, w, h] = item.target.box;
  const { Top, Right, Bottom, Left } = placementInsets(item);

  return [x + Left, y + Top, w - Left - Right, h - Top - Bottom];
}

export function outline(item: Placement): Point2D[] {
  return sourceOutline({ ...item.target, box: placementBox(item) });
}

export function sourceOutline(target: Source): Point2D[] {
  const [x, y, w, h] = target.box;

  if (target.shape === "round")
    return Array.from({ length: 48 }, (_, i) => {
      const a = (i * Math.PI) / 24 - (3 * Math.PI) / 4;
      return [x + (w * (1 + Math.cos(a))) / 2, y + (h * (1 + Math.sin(a))) / 2];
    });

  const skew = Math.min(28, w / 2);

  if (target.shape === "cut")
    return [
      [x + skew, y],
      [x + w, y],
      [x + w - skew, y + h],
      [x, y + h],
    ];

  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
}

export function closedPath(item: Placement): boolean {
  if (item.pointShape) return false;
  return item.points ? !!item.closed && item.points.length >= 3 : item.edge === "Around";
}

export function pathOf(item: Placement): Point2D[] {
  if (item.pointShape) return [pointPosition(item.target.box, item.pointShape)];
  if (item.points)
    return roundedPath(
      item.points,
      closedPath(item),
      item.rounding ?? 0,
      item.aspect ?? 1,
      item.corners,
      item.curves,
    );

  const loop = outline(item);
  if (item.edge === "Around") return loop;

  const n = loop.length / 4,
    start = ["Top", "Right", "Bottom", "Left"].indexOf(item.edge) * n;
  const part = [...loop, ...loop].slice(start, start + n + 1);

  return item.edge === "Bottom" || item.edge === "Left" ? part.reverse() : part;
}

export function hit(source: Source, [x, y]: Point2D): boolean {
  const [a, b, w, h] = source.box;
  if (source.shape === "round") return ((x - a) / w - 0.5) ** 2 + ((y - b) / h - 0.5) ** 2 <= 0.25;

  const skew = source.shape === "cut" ? Math.min(28, w / 2) : 0;

  return (
    y >= b && y <= b + h && x >= a + skew * (1 - (y - b) / h) && x <= a + w - (skew * (y - b)) / h
  );
}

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
        points: delta.points,
        joinAnchor: delta.joinAnchor,
      };

    return p;
  });
}

export function nextDecorationName(
  kind: Kind,
  items: Placement[],
  styles: Project["styles"],
  scene: number,
  target: Source,
): string | undefined {
  const key = sourceKey(target);
  const siblings = items.filter(
    (p) => p.scene === scene && sourceKey(p.target) === key && styles[p.style]?.kind === kind,
  );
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
  const index = project.items
    .filter(
      (p) =>
        p.scene === item.scene &&
        sourceKey(p.target) === sourceKey(item.target) &&
        project.styles[p.style]?.kind === kind,
    )
    .findIndex((p) => p.id === item.id);

  return index > 0 ? `${kinds[kind]} ${index + 1}` : kinds[kind];
}
