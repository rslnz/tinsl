import {
  closedPath,
  custom,
  decorationName,
  hit,
  isWeather,
  type Placement,
  type Project,
  pathOf,
  placementBox,
  type Source,
  type Style,
  screen,
  sourceKey,
  sourceName,
} from "../scene/scene.js";
import type { Point2D } from "../widget/schema.js";
import { buildWire } from "./geometry.js";

export interface Candidate {
  key: string;
  name: string;
  src: Source;
  item?: Placement;
}

function distance([x, y]: Point2D, [a, b]: Point2D, [c, d]: Point2D): number {
  const dx = c - a,
    dy = d - b;
  const t = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1)));

  return Math.hypot(x - a - t * dx, y - b - t * dy);
}

export function strokePoints(item: Placement, style: Style): Point2D[] {
  const path = [...pathOf(item)];
  const { sag, interval, spansCount } = style.effect;
  if (!sag || style.kind !== "lights") return path;

  if (closedPath(item) && path[0]) path.push(path[0]);

  return buildWire(path, interval ?? 260, sag, spansCount);
}

function nearStroke(item: Placement, style: Style, pos: Point2D): boolean {
  const points = strokePoints(item, style);
  const reach = Math.max(12, (style.effect.size ?? 18) * (style.kind === "tinsel" ? 0.6 : 1));
  const closed = closedPath(item);

  return points.some((a, i) => {
    const b = points[i + 1] ?? (closed ? points[0] : undefined);
    return b && distance(pos, a, b) <= reach;
  });
}

function candidate(src: Source): Candidate {
  return { src, name: src.name, key: sourceKey(src) };
}

export function insidePolygon([x, y]: Point2D, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (!a || !b) continue;
    const cross = a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0];
    if (cross) inside = !inside;
  }

  return inside;
}

function effectMatch(p: Placement, style: Style, pos: Point2D): "stroke" | "interior" | false {
  if (isWeather(style.kind)) {
    return hit({ ...p.target, box: placementBox(p) }, pos) ? "stroke" : false;
  }

  if (nearStroke(p, style, pos)) return "stroke";
  if (closedPath(p) && (p.points || p.target.id !== "screen") && insidePolygon(pos, pathOf(p)))
    return "interior";

  return false;
}

function recordArea(areas: Map<string, Source>, item: Placement, pos: Point2D, matched: boolean) {
  const src = item.target;
  if (custom(src) && (matched || (!item.points && hit(src, pos)))) areas.set(sourceKey(src), src);
}

export function stackAt(
  sources: Source[],
  items: Placement[],
  styles: Project["styles"],
  pos: Point2D,
): Candidate[] {
  const rows: Candidate[] = [];
  const interiors: Candidate[] = [];
  const areas = new Map<string, Source>();
  const wide: Candidate[] = [];

  for (const item of [...items].reverse().sort((a, b) => b.level - a.level)) {
    const style = styles[item.style];
    if (item.hidden || !style) continue;

    const match = effectMatch(item, style, pos);
    recordArea(areas, item, pos, Boolean(match));
    if (!match) continue;

    const bucket = isWeather(style.kind) ? wide : match === "stroke" ? rows : interiors;
    bucket.push({
      key: item.id,
      name: `${decorationName(item, { items, styles })} · ${sourceName(item.target, item.scene)}`,
      src: item.target,
      item,
    });
  }

  const targets = [...areas.values(), ...sources.filter((src) => hit(src, pos))];

  return [...rows, ...interiors, ...targets.map(candidate), ...wide];
}

export function candidatesAt(
  sources: Source[],
  items: Placement[],
  styles: Project["styles"],
  pos: Point2D | null,
  pending?: Style["kind"],
): Candidate[] {
  if (!pos) return [];
  if (!pending) return stackAt(sources, items, styles, pos);

  const areas = new Map<string, Source>();

  for (const p of items) {
    if (!custom(p.target) || p.hidden) continue;
    if (p.points && isWeather(pending)) continue;

    if (hit(p.target, pos)) areas.set(sourceKey(p.target), p.target);
  }

  return [...areas.values(), ...sources.filter((src) => hit(src, pos)), screen].map(candidate);
}

export function nextPick(
  index: number,
  count: number,
  repeat: boolean,
  hitSection?: number,
  selectedSection?: number,
) {
  if (hitSection !== undefined && hitSection !== selectedSection)
    return { index, side: hitSection };

  return { index: repeat && count > 1 ? (index + 1) % count : index, side: undefined };
}
