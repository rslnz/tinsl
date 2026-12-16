import { bounds, H, W } from "../scene/scene.js";
import type { Point2D } from "../widget/schema.js";

export function initialPath(): Point2D[] {
  return [
    [W / 10, H / 2],
    [W * 0.9, H / 2],
  ];
}

export function midpoint([x, y]: Point2D, [x2, y2]: Point2D): Point2D {
  return [(x + x2) / 2, (y + y2) / 2];
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

const OVERFLOW_X = W / 2;
const OVERFLOW_Y = H / 2;

export function movePath(
  points: Point2D[],
  index: number | null,
  dx: number,
  dy: number,
  contain = true,
): Point2D[] {
  const minX = contain ? 0 : -OVERFLOW_X;
  const maxX = contain ? W : W + OVERFLOW_X;
  const minY = contain ? 0 : -OVERFLOW_Y;
  const maxY = contain ? H : H + OVERFLOW_Y;

  if (index !== null)
    return points.map(([x, y], i) =>
      i === index ? [clamp(x + dx, minX, maxX), clamp(y + dy, minY, maxY)] : [x, y],
    );

  const [left, top, width, height] = bounds(points);
  const tx = clamp(dx, minX - left, Math.max(minX - left, maxX - left - width));
  const ty = clamp(dy, minY - top, Math.max(minY - top, maxY - top - height));

  return points.map(([x, y]) => [x + tx, y + ty]);
}

// A split inherits the old section on both sides. A merge keeps the preceding section.
export function remapSections<T>(
  overrides: Record<string, T>,
  before: Point2D[],
  after: Point2D[],
): Record<string, T> {
  if (before.length === after.length) return overrides;

  const longer = before.length > after.length ? before : after;
  const shorter = longer === before ? after : before;
  const changed = longer.findIndex(([x, y], i) => shorter[i]?.[0] !== x || shorter[i]?.[1] !== y);
  const split = after.length > before.length;
  const result: Record<string, T> = {};

  for (let i = 0; i < after.length - 1; i++) {
    const previous = i < changed ? i : split ? i - 1 : i + 1;
    const values = overrides[previous];
    if (values !== undefined) result[i] = values;
  }

  return result;
}

export type JoinAnchor = "start" | "end";

export function pathVertices(points: Point2D[], closed?: boolean): Point2D[] {
  const first = points[0];
  return closed && first ? [...points, [...first]] : points;
}

export function endsMeet(points: Point2D[]): boolean {
  const first = points[0],
    last = points.at(-1);
  return !!first && !!last && first[0] === last[0] && first[1] === last[1];
}

// Keep the seam at index zero regardless of which endpoint was dragged.
export function joinPath(points: Point2D[], anchor?: JoinAnchor): Point2D[] {
  if (points.length < 4 || (!anchor && !endsMeet(points))) return points;
  const seam = anchor === "end" ? points.at(-1) : points[0];

  return seam ? [seam, ...points.slice(1, -1)] : points;
}

export function joinAnchor(
  before: Point2D[],
  after: Point2D[],
  anchor?: JoinAnchor,
): JoinAnchor | undefined {
  if (!anchor || after.length < 4) return;
  const firstMoved = before[0]?.[0] !== after[0]?.[0] || before[0]?.[1] !== after[0]?.[1];
  const lastMoved =
    before.at(-1)?.[0] !== after.at(-1)?.[0] || before.at(-1)?.[1] !== after.at(-1)?.[1];
  if (before.length !== after.length && (firstMoved || lastMoved)) return;
  if (firstMoved === lastMoved) return anchor;
  return firstMoved ? "end" : "start";
}
