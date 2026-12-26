import {
  closedPath,
  custom,
  decorationName,
  hit,
  needsArea,
  type Placement,
  type Project,
  pathOf,
  placementBox,
  type Source,
  type Style,
  sourceKey,
  sourceName,
  usesParticleInsets,
} from "../scene/scene.js";
import type { Point2D } from "../widget/schema.js";
import { buildWire } from "./geometry.js";
import { pointPosition } from "./point-shape.js";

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

export function strokePoints(item: Placement, style: Style, poly?: Point2D[]): Point2D[] {
  const path = [...(poly ?? pathOf(item))];
  const { sag, interval, spansCount } = style.effect;
  if (!sag || style.kind !== "lights") return path;

  if (closedPath(item) && path[0]) path.push(path[0]);

  return buildWire(path, interval ?? 260, sag, spansCount);
}

function nearStroke(item: Placement, style: Style, pos: Point2D, poly?: Point2D[]): boolean {
  const points = strokePoints(item, style, poly);
  const reach = Math.max(20, (style.effect.size ?? 18) * (style.kind === "tinsel" ? 0.6 : 1));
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

function polygonArea(poly: Point2D[]): number {
  let sum = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j];
    const b = poly[i];
    if (a && b) sum += a[0] * b[1] - b[0] * a[1];
  }

  return Math.abs(sum) / 2;
}

function effectMatch(
  p: Placement,
  style: Style,
  pos: Point2D,
  poly?: Point2D[],
): "stroke" | "interior" | false {
  if (p.pointShape) {
    const [x, y] = pointPosition(p.target.box, p.pointShape);
    return Math.hypot(pos[0] - x, pos[1] - y) <= 24 ? "stroke" : false;
  }

  if (usesParticleInsets(p, style.kind)) {
    return hit({ ...p.target, box: placementBox(p) }, pos) ? "interior" : false;
  }

  if (!needsArea(style.kind) && nearStroke(p, style, pos, poly)) return "stroke";
  if (
    closedPath(p) &&
    (p.points || p.target.id !== "screen" || needsArea(style.kind)) &&
    insidePolygon(pos, poly ?? pathOf(p))
  )
    return "interior";

  return false;
}

function recordArea(areas: Map<string, Source>, item: Placement, pos: Point2D, matched: boolean) {
  const src = item.target;
  if (custom(src) && (matched || (!item.points && hit(src, pos)))) areas.set(sourceKey(src), src);
}

function itemPolygon(item: Placement, style: Style): Point2D[] | undefined {
  if (item.pointShape || usesParticleInsets(item, style.kind) || !closedPath(item)) return;
  return pathOf(item);
}

export function candidatesAt(
  sources: Source[],
  items: Placement[],
  styles: Project["styles"],
  pos: Point2D | null,
): Candidate[] {
  if (!pos) return [];

  const rows: Candidate[] = [];
  const interiors: Array<{ area: number; entry: Candidate }> = [];
  const areas = new Map<string, Source>();
  const wide: Candidate[] = [];

  for (const item of [...items].reverse().sort((a, b) => b.level - a.level)) {
    const style = styles[item.style];
    if (item.hidden || !style) continue;

    const poly = itemPolygon(item, style);
    const match = effectMatch(item, style, pos, poly);
    recordArea(areas, item, pos, Boolean(match));
    if (!match) continue;

    const entry: Candidate = {
      key: item.id,
      name: `${decorationName(item, { items, styles })} · ${sourceName(item.target, item.scene)}`,
      src: item.target,
      item,
    };
    if (match === "stroke") rows.push(entry);
    else if (usesParticleInsets(item, style.kind) || needsArea(style.kind)) wide.push(entry);
    else interiors.push({ area: polygonArea(poly ?? pathOf(item)), entry });
  }

  interiors.sort((a, b) => a.area - b.area);
  const targets = [...areas.values(), ...sources.filter((src) => hit(src, pos))];

  return [...rows, ...interiors.map((i) => i.entry), ...targets.map(candidate), ...wide];
}
