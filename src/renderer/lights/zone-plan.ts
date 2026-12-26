import { curveLength, type DecorEffect, type Point2D } from "../../shared/index.js";
import { bands, type Part, slice, zoneGeometry } from "../../shared/zones/geometry.js";
import { shapeCurve } from "../canvas.js";
import { garlandBulbLayout } from "./frame-runs.js";

interface Slot {
  x: number;
  y: number;
  dx: number;
  dy: number;
  distance: number;
  part: number;
  phase: number;
}

function paintKey({ style: s }: Part) {
  return [s.visible !== false, s.wireStyle ?? "single", s.wireColor, s.wireOpacity ?? 100].join(
    "/",
  );
}

function spacingRuns(parts: Part[], closed: boolean) {
  const groups = bands(parts, (p) => String(p.style.spacing ?? 40));
  const first = groups[0],
    last = groups.at(-1);
  if (closed && first && last && first !== last && first.key === last.key) {
    last.end += first.end;
    groups.shift();
  }

  return groups;
}

function samples(curve: Point2D[], parts: Part[], edges: Point2D[][], closed: boolean) {
  const total = curveLength(curve);
  const groups = spacingRuns(parts, closed);
  const positions: number[] = [];
  for (const { start, end, style } of groups) {
    const length = end - start,
      spacing = Math.max(4, style.spacing ?? 40);
    if (groups.length > 1 && length < spacing / 2) continue;
    const { step, offset } = garlandBulbLayout(
      length,
      spacing,
      0,
      groups.length === 1 ? edges : undefined,
    );
    for (let n = 0; n < 12000 && offset + n * step < length - 1e-6; n++)
      positions.push(total > 0 ? (start + offset + n * step) % total : 0);
  }

  return positions.sort((a, b) => a - b);
}

function partIndexAt(parts: Part[], start: number, distance: number) {
  let j = start;
  while (j < parts.length - 1 && distance >= (parts[j]?.end ?? 0)) j++;
  return j;
}

function waveKey(part: Part) {
  return [
    part.style.waveOrigin,
    part.style.blinkMode,
    part.style.blinkDir ?? "right",
    part.style.cycles,
  ].join("/");
}

function locate(curve: Point2D[], parts: Part[], positions: number[], closed: boolean) {
  const slots: Slot[] = [];
  const total = curveLength(curve);
  if (total <= 0) return slots;
  const frequency = closed
    ? (Math.max(1, Math.round(total / 360)) * 2 * Math.PI) / total
    : (2 * Math.PI) / 360;
  const waveRuns = parts.some((p) => p.style.waveOrigin === "zone") ? bands(parts, waveKey) : [];
  let i = 0,
    j = 0,
    start = 0;
  for (let k = 1; k < curve.length; k++) {
    const a = curve[k - 1] as Point2D;
    const b = curve[k] as Point2D;
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      len = Math.hypot(dx, dy);
    if (len <= 0) continue;
    while ((positions[i] ?? Infinity) < start + len) {
      const distance = positions[i++] ?? 0;
      j = partIndexAt(parts, j, distance);
      const t = (distance - start) / len;
      slots.push({
        x: a[0] + t * dx,
        y: a[1] + t * dy,
        dx: dx / len,
        dy: dy / len,
        distance,
        part: j,
        phase: phaseAt(parts, waveRuns, j, distance, total, frequency),
      });
    }

    start += len;
  }

  return slots;
}

function phaseAt(
  parts: Part[],
  runs: { start: number; end: number }[],
  i: number,
  distance: number,
  total: number,
  frequency: number,
) {
  const p = parts[i];
  if (p?.style.waveOrigin !== "zone") return distance * frequency;
  const range = runs.find((run) => distance < run.end);
  if (!range) return 0;
  const start = range.start,
    length = range.end - start;
  const local = (distance - start + total) % total;
  return ((p.style.blinkDir === "left" ? local - length : local) * 2 * Math.PI) / 360;
}

export function zonePlan(
  runs: readonly Point2D[][],
  effect: DecorEffect,
  seed: number,
  closed: boolean,
) {
  const { curve, parts, edges } = zoneGeometry(runs, effect, (base, style) =>
    shapeCurve(base, style.wireShape, seed, 1),
  );
  const cut = slice(curve);
  const wires = bands(parts, paintKey)
    .filter((b) => b.style.visible !== false)
    .map((b) => ({ style: b.style, curve: cut(b.start, b.end) }));
  const positions = samples(curve, parts, edges, closed);
  return { curve, wires, parts, slots: locate(curve, parts, positions, closed) };
}

export type ZonePlan = ReturnType<typeof zonePlan>;
