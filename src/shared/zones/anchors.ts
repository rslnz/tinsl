import { measurePath } from "../geometry/contour.js";
import type { Video } from "../geometry/obs-geometry.js";
import { closedPath, H, type Placement, pathOf, type Style, W } from "../scene/scene.js";
import { type Dividers, intervals, repartition } from "./dividers.js";

export function cornerStops(item: Placement, size: Video) {
  const path = pathOf(item),
    closed = closedPath(item);
  const anchors = item.points ?? path;
  const measure = measurePath(path, closed, (size.width * H) / (size.height * W));
  return anchors.map((p, i) => {
    if (!closed && (!i || i === anchors.length - 1)) return -1;
    if (!item.points && item.target.shape === "round") return -1;
    return measure.nearest(p);
  });
}

export function splitCorners(style: Style, closed: boolean, stops: number[]) {
  const rows = style.dividers ? intervals(style.dividers) : [];
  const cuts = [...(style.dividers?.cuts ?? [])];
  for (const n of stops)
    if (n >= 0 && n < 1 && !cuts.some((c) => Math.abs(c - n) < 1e-7)) cuts.push(n);
  if (cuts.length < (closed ? 2 : 1)) return style;
  cuts.sort((a, b) => a - b);
  const next = repartition(style, closed, cuts, rows);
  const pins = cuts.map((n) => stops.findIndex((p) => p >= 0 && Math.abs(n - p) < 1e-7));
  return { ...next, dividers: { ...next.dividers, closed, cuts, pins } };
}

export function anchored(d: Dividers, stops: number[]) {
  if (!d.pins?.some((i) => i >= 0)) return d;
  const fixed = d.cuts
    .flatMap((from, i) => {
      const to = stops[d.pins?.[i] ?? -1];
      return to === undefined || to < 0 ? [] : [{ from, to }];
    })
    .sort((a, b) => a.from - b.from);
  const first = fixed[0],
    last = fixed.at(-1);
  if (!first || !last) return d;
  if (d.closed) {
    fixed.unshift({ from: last.from - 1, to: last.to - 1 });
    fixed.push({ from: first.from + 1, to: first.to + 1 });
  } else {
    fixed.unshift({ from: 0, to: 0 });
    fixed.push({ from: 1, to: 1 });
  }

  if (fixed.some((p, i) => i > 0 && p.to <= (fixed[i - 1]?.to ?? -Infinity))) return d;
  const cuts = d.cuts.map((n) => {
    const i = fixed.findIndex((p) => p.from >= n);
    const a = fixed[i - 1],
      b = fixed[i];
    if (!a || !b) return b?.to ?? n;
    const value = a.to + ((n - a.from) * (b.to - a.to)) / (b.from - a.from);
    return value - Math.floor(value);
  });
  return { ...d, cuts };
}
