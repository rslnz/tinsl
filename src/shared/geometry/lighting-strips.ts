import { localTilt } from "../widget/lighting.js";
import type { DecorEffect, Lighting, Point2D } from "../widget/schema.js";
import { styledRuns } from "../zones/zones.js";
import { beamAngles } from "./lighting-geometry.js";

export interface Strip {
  points: Point2D[];
  light: Lighting;
  closed: boolean;
}

export function samePoint(a?: Point2D, b?: Point2D) {
  return !!a && !!b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6;
}

function stripKey(value: Lighting, closed: boolean): string {
  const { color, intensity, distance, softness, spread, tilt, side, motion, speed, depth } = value;
  const moving = motion !== "off" && speed > 0 && depth > 0;
  return JSON.stringify([
    color.toLowerCase(),
    intensity,
    distance,
    softness,
    spread,
    closed ? localTilt(tilt) : tilt === -180 ? 180 : tilt,
    closed ? side : null,
    moving ? [motion, speed, depth] : null,
  ]);
}

function groupsForPath(
  effect: DecorEffect,
  light: Lighting,
  points: Point2D[],
  closed: boolean,
): Strip[] {
  if (!Object.keys(effect.segmentOverrides ?? {}).length) return [{ points, light, closed }];

  const edges = points
    .slice(0, closed ? points.length : -1)
    .map((a, i) => [a, points[(i + 1) % points.length] ?? a]);
  const groups: Strip[] = [];
  let previous: string | undefined;
  const runs = effect.zoneRuns
    ? styledRuns(edges, effect.zoneRuns, effect.segmentOverrides)
    : edges.map((curve, i) => ({ curve, override: effect.segmentOverrides?.[i] }));
  for (const { curve, override } of runs) {
    if (override?.visible === false) {
      previous = undefined;
      continue;
    }

    const value = { ...light, ...override?.lighting };
    const key = stripKey(value, closed);
    const last = groups.at(-1);
    if (last && key === previous) last.points.push(...curve.slice(1));
    else groups.push({ points: curve, light: value, closed: false });
    previous = key;
  }

  const first = groups[0],
    last = groups.at(-1);
  if (
    closed &&
    runs[0]?.override?.visible !== false &&
    runs.at(-1)?.override?.visible !== false &&
    first &&
    last &&
    samePoint(first.points[0], last.points.at(-1)) &&
    stripKey(first.light, closed) === stripKey(last.light, closed)
  ) {
    if (first === last) return [{ points, light: first.light, closed: true }];
    first.points = [...last.points.slice(0, -1), ...first.points];
    groups.pop();
  }

  return groups;
}

export function clockwise(points: Point2D[]): boolean {
  let area = 0;
  let prev = points.at(-1);
  for (const p of points) {
    if (prev) area += prev[0] * p[1] - prev[1] * p[0];
    prev = p;
  }

  return area > 0;
}

export function strips(effect: DecorEffect, light: Lighting, points: Point2D[], closed: boolean) {
  if (closed && points.length > 1 && samePoint(points[0], points.at(-1)))
    points = points.slice(0, -1);
  const outsideLeft = !closed || clockwise(points);
  return groupsForPath(effect, light, points, closed).map((part) => {
    const { tilt, side } = part.light;
    // Keep the tangential component when the dial crosses to the other side.
    const left = closed ? outsideLeft === (side === "outside") : Math.abs(tilt) <= 90;
    const local = localTilt(tilt);
    return { ...part, left, light: local === tilt ? part.light : { ...part.light, tilt: local } };
  });
}

export function cornerAngles(a: Strip, b: Strip, left: boolean) {
  const corner = a.points.at(-1),
    prev = a.points.at(-2),
    next = b.points[1];
  if (!corner || !prev || !next || !samePoint(corner, b.points[0])) return;
  const [x, y] = corner;
  const turn = left ? 1 : -1;
  const start = Math.atan2(y - prev[1], x - prev[0]) - (turn * Math.PI) / 2;
  const end = Math.atan2(next[1] - y, next[0] - x) - (turn * Math.PI) / 2;
  const tiltA = (beamAngles(a.light.tilt, a.light.spread).end * Math.PI) / 180;
  const tiltB = (-beamAngles(b.light.tilt, b.light.spread).start * Math.PI) / 180;
  const arc = turn * Math.atan2(Math.sin(end - start), Math.cos(end - start)) - tiltA - tiltB;
  if (arc < 0.001) return;
  return { x, y, turn, rotation: start + turn * tiltA, arc: Math.min(arc, 2 * Math.PI) };
}
