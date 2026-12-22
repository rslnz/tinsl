import { buildWire, curveLength } from "../geometry/geometry.js";
import type { DecorEffect, Point2D, SegmentParams } from "../widget/schema.js";
import { styledRuns } from "./zones.js";

export interface ContourRun {
  points: Point2D[];
  patch?: SegmentParams;
  start: number;
  end: number;
}

export function hasLocalStyle(effect: DecorEffect) {
  return Object.values(effect.segmentOverrides ?? {}).some(
    (section) => Object.keys(section).some((key) => key !== "visible") || section.visible === false,
  );
}

// Preserve the distance travelled through hidden parts for continuous animation.
export function contourRuns(
  points: readonly Point2D[],
  effect: DecorEffect,
  sourceEdges?: readonly number[],
) {
  return stitch(contourEdges(points), effect, sourceEdges);
}

function contourEdges(points: readonly Point2D[]) {
  const edges: Point2D[][] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    if (a && b) edges.push([a, b]);
  }

  return edges;
}

// Shape the wire before dividing it. A style boundary must not create a new support.
export function tinselPath(points: readonly Point2D[], effect: DecorEffect, smooth = false) {
  const interval = Math.max(10, Math.min(6000, effect.interval ?? 260));
  const sag = Math.max(0, Math.min(100, effect.sag ?? 0));
  const wire = (line: readonly Point2D[]) =>
    buildWire(line, interval, sag, effect.spansCount, smooth);
  if (!hasLocalStyle(effect)) return { curve: wire(points) };
  if (smooth) {
    const curve = wire(points);
    return { curve, runs: contourRuns(curve, effect) };
  }

  const edges = contourEdges(points).map(wire);
  return {
    curve: edges.flatMap((edge, i) => (i ? edge.slice(1) : edge)),
    runs: stitch(edges, effect),
  };
}

function stitch(edges: Point2D[][], effect: DecorEffect, sourceEdges?: readonly number[]) {
  const parts = styledRuns(edges, effect.zoneRuns, effect.segmentOverrides, sourceEdges);
  const result: ContourRun[] = [];
  let walked = 0;
  let previous: string | undefined;
  const keys = new Map<SegmentParams, string>();
  for (const { curve, override } of parts) {
    const length = curveLength(curve);
    if (length < 1e-7) continue;
    const start = walked;
    walked += length;
    if (override?.visible === false) {
      previous = undefined;
      continue;
    }

    const key = override ? (keys.get(override) ?? JSON.stringify(override)) : "{}";
    if (override) keys.set(override, key);
    const last = result.at(-1);
    if (last && previous === key) {
      last.points.push(...curve.slice(1));
      last.end = walked;
    } else result.push({ points: curve.slice(), start, end: walked, patch: override });
    previous = key;
  }

  for (const run of result) {
    run.start /= walked;
    run.end /= walked;
  }

  return result;
}

// A divider along a continuous surface changes its style, not the silhouette of its ends.
export function joinedRuns(points: readonly Point2D[], effect: DecorEffect) {
  const runs = contourRuns(points, effect);
  const total = curveLength(points);
  const joins = runs.map((run, i) => {
    const next = runs[i + 1] ?? runs[0];
    if (!next || !(run.end === next.start || (run.end === 1 && next.start === 0))) return false;
    const a = run.points.at(-2),
      b = run.points.at(-1),
      c = next.points[1];
    if (!a || !b || !c || b[0] !== next.points[0]?.[0] || b[1] !== next.points[0]?.[1])
      return false;
    const x = b[0] - a[0],
      y = b[1] - a[1],
      u = c[0] - b[0],
      v = c[1] - b[1];
    return x * u + y * v > 0.95 * Math.hypot(x, y) * Math.hypot(u, v);
  });
  return runs.map((run, i) => ({
    ...run,
    offset: run.start * total,
    length: (run.end - run.start) * total,
    joinStart: !!joins.at(i - 1),
    joinEnd: !!joins[i],
  }));
}

export function distanceToEnd(at: number, length: number, joinStart = false, joinEnd = false) {
  return Math.max(0, Math.min(joinStart ? length : at, joinEnd ? length : length - at));
}

export type JoinedRun = ReturnType<typeof joinedRuns>[number];
