import { measurePath } from "../geometry/contour.js";
import { buildWire, curveLength } from "../geometry/geometry.js";
import type { DecorEffect, EffectParams, Point2D } from "../widget/schema.js";
import { styledRuns } from "./zones.js";
export interface Part {
  curve: Point2D[];
  zone?: number;
  local?: EffectParams;
  style: EffectParams;
  start: number;
  end: number;
}
interface Band {
  start: number;
  end: number;
  style: EffectParams;
  key: string;
}
export function bands(parts: Part[], key: (p: Part) => string) {
  const list: Band[] = [];
  for (const p of parts) {
    const last = list.at(-1),
      value = key(p);
    if (last && last.key === value) last.end = p.end;
    else list.push({ start: p.start, end: p.end, style: p.style, key: value });
  }

  return list;
}

export function slice(points: Point2D[]) {
  const m = measurePath(points, false, 1);
  return (start: number, end: number) => {
    const a = start / (m.total || 1),
      b = end / (m.total || 1);
    return [
      m.at(a),
      ...points.filter((_, i) => (m.stops[i] ?? 0) > a + 1e-10 && (m.stops[i] ?? 0) < b - 1e-10),
      m.at(Math.min(1, b)),
    ];
  };
}

function geometry(p: Part) {
  const { sag = 0, spansCount, wireShape = "straight" } = p.style;
  return [sag, sag ? spansCount : 0, wireShape].join("/");
}

export function zoneGeometry(
  runs: readonly Point2D[][],
  effect: DecorEffect,
  shape: (base: Point2D[], style: EffectParams) => Point2D[] = (base) => base,
) {
  const parts: Part[] = [],
    edges: Point2D[][] = [];
  let start = 0;
  for (const { run, sections } of groupedEdges(runs, effect)) {
    let walked = 0;
    const source = sections.map(({ curve, zone, override }) => {
      const from = walked;
      walked += curveLength(curve);
      return {
        curve,
        zone,
        local: override,
        style: { ...effect, ...override },
        start: from,
        end: walked,
      };
    });
    const cut = slice(run);
    for (const band of bands(source, geometry)) {
      const { sag = 0, interval = 260, spansCount } = band.style;
      const base = cut(band.start, band.end);
      const wire = buildWire(base, interval, sag, spansCount, base.length > 2);
      const edge = shape(wire, band.style);
      edges.push(edge);
      const segment = slice(edge);
      const ratio = curveLength(edge) / (band.end - band.start || 1);
      for (const part of source) {
        if (part.start < band.start || part.end > band.end) continue;
        const curve = segment((part.start - band.start) * ratio, (part.end - band.start) * ratio);
        const end = start + curveLength(curve);
        parts.push({ ...part, curve, start, end });
        start = end;
      }
    }
  }

  return { parts, edges, curve: edges.flatMap((e, i) => (i ? e.slice(1) : e)) };
}

function groupedEdges(runs: readonly Point2D[][], effect: DecorEffect) {
  const groups: { run: Point2D[]; sections: ReturnType<typeof styledRuns> }[] = [];
  for (const [index, run] of runs.entries()) {
    const spans = effect.zoneRuns?.[index];
    const sections = spans
      ? styledRuns([run], { 0: spans }, effect.segmentOverrides)
      : [{ curve: run, zone: index, override: effect.segmentOverrides?.[index] }];
    const prev = groups.at(-1);
    if (prev && effect.curveGroups && effect.curveGroups[index] === effect.curveGroups[index - 1]) {
      prev.run.push(...run.slice(1));
      prev.sections.push(...sections);
    } else groups.push({ run: run.slice(), sections });
  }

  return groups;
}
