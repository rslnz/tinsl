import { measurePath } from "../geometry/contour.js";
import type { Video } from "../geometry/obs-geometry.js";
import { aspectOf, closedPath, type Placement, pathOf } from "../scene/scene.js";
import type { Dividers } from "./dividers.js";

export function cornerStops(item: Placement, size: Video) {
  const path = pathOf(item),
    closed = closedPath(item);
  const anchors = item.points ?? path;
  const measure = measurePath(path, closed, aspectOf(size));

  return anchors.map((p, i) => {
    if (!closed && (!i || i === anchors.length - 1)) return -1;
    if (!item.points && item.target.shape === "round") return -1;
    return measure.nearest(p);
  });
}

export function wrapUnit(n: number) {
  const r = n - Math.floor(n);
  return r >= 1 ? 0 : r;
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

  const normalize = (v: number) => (d.closed ? wrapUnit(v) : Math.min(1 - 1e-7, Math.max(1e-7, v)));
  const cuts = d.cuts.map((n) => {
    const i = fixed.findIndex((p) => p.from >= n);
    const a = fixed[i - 1],
      b = fixed[i];
    if (!a || !b) return normalize(b?.to ?? n);
    if (n === b.from) return normalize(b.to);

    const value = a.to + ((n - a.from) * (b.to - a.to)) / (b.from - a.from);
    return normalize(value);
  });

  if (new Set(cuts).size !== cuts.length) return d;
  return { ...d, cuts };
}
