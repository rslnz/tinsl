import { measurePath } from "../geometry/contour.js";
import type { Video } from "../geometry/obs-geometry.js";
import { aspectOf, H } from "../scene/geometry.js";
import type { Point2D, SegmentParams } from "../widget/schema.js";

type StyleRange = [number, number];

export interface Zone {
  start: number;
  length: number;
}

export function ruler(path: Point2D[], closed: boolean, size: Video) {
  const aspect = aspectOf(size);
  const measure = measurePath(path, closed, aspect);
  const total = (measure.total * size.height) / H;
  const at = (n: number) => measure.at(n / (total || 1));
  const stops = measure.stops.map((n) => n * total);
  const slice = ([start, end]: StyleRange) =>
    measure.slice(start / (total || 1), end / (total || 1));

  return {
    total,
    closed,
    aspect,
    at,
    stops,
    slice,
    nearest: (p: Point2D) => measure.nearest(p) * total,
  };
}

export function pieces({ start, length }: Zone, total: number, closed: boolean): StyleRange[] {
  if (start >= total || length <= 0) return [];
  const end = start + Math.min(length, total);
  const parts: StyleRange[] = [[start, Math.min(end, total)]];
  if (closed && end > total + 1e-7) parts.push([0, end - total]);
  return parts;
}

function subtract(parts: StyleRange[], [a, b]: StyleRange): StyleRange[] {
  const result: StyleRange[] = [];
  for (const [x, y] of parts) {
    if (x < a) result.push([x, Math.min(a, y)]);
    if (y > b) result.push([Math.max(b, x), y]);
  }

  return result;
}

// Preserve stored distances when a shorter closed path wraps into another zone.
export function layoutZones(items: Zone[], total: number, closed: boolean) {
  let free: StyleRange[] = total > 0 ? [[0, total]] : [];
  const rows = items.map((zone) => {
    const visible: StyleRange[] = [];
    for (const [a, b] of pieces(zone, total, closed)) {
      for (const [x, y] of free) if (a < y && b > x) visible.push([Math.max(a, x), Math.min(b, y)]);
      free = subtract(free, [a, b]);
    }

    const shown = visible.reduce((sum, [a, b]) => sum + b - a, 0);
    return { visible, overflow: zone.length - shown > 1e-6 };
  });
  return { rows, free };
}

export type ZoneRuns = Record<number, [number, number, number][]>;

export function zoneRuns(
  { total, stops, closed }: ReturnType<typeof ruler>,
  items: Zone[],
): ZoneRuns {
  const { rows } = layoutZones(items, total, closed);
  const runs: ZoneRuns = {};
  for (const [i, a] of stops.entries()) {
    const b = stops[i + 1];
    if (b === undefined || b <= a) continue;
    rows.forEach(({ visible }, id) => {
      for (const [x, y] of visible) {
        if (x >= b || y <= a) continue;
        const start = Math.max(0, (x - a) / (b - a)),
          end = Math.min(1, (y - a) / (b - a));
        if (start >= end) continue;
        runs[i] ??= [];
        runs[i].push([start, end, id]);
      }
    });
  }

  return runs;
}

export function styledRuns(
  curves: Point2D[][],
  runs: ZoneRuns | undefined,
  overrides?: Record<string, SegmentParams>,
  sourceEdges?: readonly number[],
) {
  const result: { curve: Point2D[]; zone?: number; override?: SegmentParams }[] = [];

  curves.forEach((curve, i) => {
    const edge = sourceEdges?.[i] ?? i;
    if (!runs) {
      result.push({ curve, zone: edge, override: overrides?.[edge] });
      return;
    }

    const spans = runs[edge];
    if (!spans?.length) {
      result.push({ curve });
      return;
    }

    const measure = measurePath(curve, false, 1);
    let from = 0;

    function append(to: number, id?: number) {
      if (to <= from) return;
      result.push({
        curve: measure.slice(from, to),
        zone: id,
        override: id === undefined ? undefined : overrides?.[id],
      });
      from = to;
    }

    for (const [x, y, id] of [...spans].sort((a, b) => a[0] - b[0])) {
      append(x);
      append(y, id);
    }

    append(1);
  });
  return result;
}
