import { contourGeometry, roundedPath, type StyleRange } from "./contour.js";
import { type Dividers, intervals } from "./dividers.js";
import type { Video } from "./obs-geometry.js";
import {
  type AtmosphereLayer,
  type CanvasLayer,
  type CanvasWidget,
  createAtmosphereLayer,
  createEffect,
  type DecorEffect,
  type PathPoint,
  type Point2D,
} from "./widget-schema.js";
import { ruler, type Zones, zoneRuns } from "./zones.js";

export const W = 1280,
  H = 720;

export const kinds = {
  lights: "Lights",
  tinsel: "Tinsel",
  cap: "Snow cap",
  icicles: "Icicles",
  snow: "Snowfall",
  spark: "Sparkles",
};

export type Kind = keyof typeof kinds;

export type Mode = "source" | "area";

export type Edge = "Top" | "Around" | "Bottom" | "Left" | "Right";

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
  rotationBase?: import("./transform-path.js").RotationBase;
  lockRatio?: boolean;
  curves?: import("./bezier.js").Curves;
  contour?: string;
  rounding?: number;
  corners?: import("./corners.js").Corners;
  aspect?: number;
  ranges?: StyleRange[];
  closed?: boolean;
  joinAnchor?: "start" | "end";
  savedPath?: Point2D[];
  savedClosed?: boolean;
  offset: number;
  insets?: Partial<Insets>;
};

export type Style = {
  dividers?: Dividers;
  zones?: Zones;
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

export function isWeather(kind: Kind) {
  return kind === "snow" || kind === "spark";
}

export function isEmptyShape(item: Placement): boolean {
  return !item.style;
}

export function styleFor(kind: Kind): Style {
  const effect = createEffect(kind === "lights" || isWeather(kind) ? "garland" : kind);

  const weather = {
    ...createAtmosphereLayer("particles"),
    size: kind === "spark" ? 14 : 10,
    density: kind === "spark" ? 60 : 120,
    speed: kind === "spark" ? 16 : 45,
  };

  if (kind === "spark")
    Object.assign(weather, { colors: ["#ffdb83", "#fff9de"], flakeShapes: ["star"], glow: 60 });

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
    edge: kind === "lights" || kind === "tinsel" ? "Around" : "Top",
    offset: target.id === "screen" && !isWeather(kind) ? 24 : 0,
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

export function placementInsets(item: Placement): Insets {
  const [, , w, h] = item.target.box;

  const horizontal = insetLimit(w),
    vertical = insetLimit(h);
  const uniform = Math.min(horizontal, vertical, item.offset);

  return {
    Top: Math.min(vertical, item.insets?.Top ?? uniform),
    Right: Math.min(horizontal, item.insets?.Right ?? uniform),
    Bottom: Math.min(vertical, item.insets?.Bottom ?? uniform),
    Left: Math.min(horizontal, item.insets?.Left ?? uniform),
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
  return item.points ? !!item.closed && item.points.length >= 3 : item.edge === "Around";
}

export function pathOf(item: Placement): Point2D[] {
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

export const sides = ["Top", "Right", "Bottom", "Left"] as const;

export function sideIndex(item: Placement): number {
  return item.points || item.edge === "Around" ? -1 : sides.indexOf(item.edge);
}

function renderEffect(item: Placement, style: Style) {
  const effect = { ...style.effect, id: item.id };
  const local = effect.segmentOverrides;
  if (style.dividers || style.zones || !local || style.kind !== "lights" || item.points)
    return effect;

  const edge = sideIndex(item);

  const stride = item.target.shape === "round" ? 12 : 1;

  const overrides: NonNullable<DecorEffect["segmentOverrides"]> = {};

  for (let i = 0; i < (edge < 0 ? 4 : 1) * stride; i++) {
    const patch = local[edge < 0 ? Math.floor(i / stride) : edge];

    if (patch) overrides[i] = patch;
  }

  return { ...effect, segmentOverrides: overrides };
}

export function layer(item: Placement, style: Style, size?: Video): CanvasLayer {
  const id = item.id;

  if (isWeather(style.kind))
    return {
      ...style.weather,
      id,
      clipPath: (item.points && item.points.length >= 3 ? pathOf(item) : outline(item)).map(
        ([x, y]) => [x / W, y / H],
      ),
    };

  const effect = renderEffect(item, style);
  const contour = item.points
    ? contourGeometry(
        item.points,
        closedPath(item),
        item.rounding ?? 0,
        item.aspect ?? 1,
        item.corners,
        item.curves,
      )
    : undefined;
  const split =
    !style.dividers &&
    !style.zones &&
    contour &&
    effect.segmentOverrides &&
    (item.rounding || item.corners)
      ? contour
      : undefined;
  if (split && effect.segmentOverrides) {
    const overrides = effect.segmentOverrides;
    effect.segmentOverrides = Object.fromEntries(
      split.indices.flatMap((index, i) => {
        const patch = overrides[index];
        return patch ? [[i, patch]] : [];
      }),
    );
  }

  const path = contour?.points ?? pathOf(item);
  assignRuns(effect, item, style, path, size, contour?.indices);
  const points: PathPoint[] = path.map(([x, y]) => [x / W, y / H, 1]);

  return {
    id,
    kind: "path",
    points,
    editableContour: style.kind === "lights",
    closed: closedPath(item),
    effects: [effect],
  };
}

export function widget(
  items: Placement[],
  styles: Record<string, Style>,
  size?: Video,
): CanvasWidget {
  return {
    id: "studio",
    type: "canvas",
    layers: items
      .filter((p) => !isEmptyShape(p) && Boolean(styles[p.style]))
      .map((p) => layer(p, styles[p.style] as Style, size)),
  };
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

export function exportItems(items: Placement[], source?: Source): Placement[] {
  return items
    .filter(
      (item) =>
        !item.hidden &&
        !isEmptyShape(item) &&
        (!source || sourceKey(item.target) === sourceKey(source)),
    )
    .sort((a, b) => a.level - b.level);
}

function assignRuns(
  effect: DecorEffect,
  item: Placement,
  style: Style,
  path: Point2D[],
  size?: Video,
  indices?: number[],
) {
  if (indices && (item.curves || item.rounding || item.corners)) {
    effect.curveGroups = indices;
  }

  if (style.dividers) {
    const video = size ?? { width: W, height: H };
    const { total } = ruler(path, closedPath(item), video);
    const items = intervals(style.dividers).map((z) => ({
      start: z.start * total,
      length: z.length * total,
    }));
    effect.zoneRuns = zoneRuns(path, closedPath(item), { items, size: video, reference: total });
  } else if (style.zones) effect.zoneRuns = zoneRuns(path, closedPath(item), style.zones, size);
}
