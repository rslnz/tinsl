import { contourGeometry } from "./contour.js";
import { intervals, repartition } from "./dividers.js";
import type { Video } from "./obs-geometry.js";
import {
  blank,
  closedPath,
  type Placement,
  type Project,
  pathOf,
  type Style,
  sideIndex,
} from "./scene.js";
import { onLine } from "./standalone-frame.js";
import { anchored, cornerStops } from "./zone-anchors.js";
import { ruler, type Zone } from "./zones.js";

function fromSections(item: Placement, style: Style, size: Video): Style {
  const old = style.effect.segmentOverrides;
  if (style.zones || style.kind !== "lights" || !old || !Object.keys(old).length) return style;

  const closed = closedPath(item);
  const path = pathOf(item);
  const metric = ruler(path, closed, size);
  if (!metric.total) return style;
  const edge = sideIndex(item);
  const indices = item.points
    ? contourGeometry(item.points, closed, item.rounding ?? 0, item.aspect ?? 1, item.corners)
        .indices
    : path.map((_, i) =>
        edge >= 0 ? edge : Math.floor(i / (item.target.shape === "round" ? 12 : 1)),
      );

  const items: Zone[] = [];
  const segmentOverrides: typeof old = {};
  for (const [key, patch] of Object.entries(old)) {
    const id = Number(key);
    const length = indices.reduce(
      (sum, n, i) =>
        n === id ? sum + ((metric.stops[i + 1] ?? metric.total) - (metric.stops[i] ?? 0)) : sum,
      0,
    );
    if (length <= 0) continue;
    const first = indices.findIndex(
      (n, i) => n === id && (i === 0 ? indices.at(-1) : indices[i - 1]) !== id,
    );
    segmentOverrides[items.length] = patch;
    items.push({ start: metric.stops[first] ?? 0, length });
  }

  return {
    ...style,
    effect: { ...style.effect, segmentOverrides },
    zones: { size: { width: size.width, height: size.height }, items, reference: metric.total },
  };
}

function migrate(item: Placement, original: Style, size: Video): Style {
  const closed = closedPath(item);
  const existing = original.dividers;
  if (existing) {
    if (existing.closed === closed) {
      if (!existing.pins) return original;
      const dividers = anchored(existing, cornerStops(item, size));
      return dividers.cuts.every((n, i) => Math.abs(n - (existing.cuts[i] ?? 0)) < 1e-9)
        ? original
        : { ...original, dividers };
    }

    return changeSeam(original, existing, closed);
  }

  const style = fromSections(item, original, size);
  if (!style.zones) return style;
  const { items, reference } = style.zones;
  const rows = items.map(({ start, length }) => ({
    start: start / reference,
    length: length / reference,
  }));
  const ends = rows.flatMap(({ start, length }) => [start, start + length]);
  const cuts = [
    ...new Set(
      ends
        .map((n) => Math.round(n * 1e10) / 1e10)
        .map((n) => (closed ? n % 1 : n))
        .filter((n) => n >= 0 && n < 1 && (closed || n > 0)),
    ),
  ].sort((a, b) => a - b);
  if (cuts.length < (closed ? 2 : 1)) {
    const effect = { ...style.effect, ...style.effect.segmentOverrides?.[0] };
    delete effect.segmentOverrides;
    const next = { ...style, effect };
    delete next.zones;
    return next;
  }

  return repartition(style, closed, cuts, rows);
}

export function upgradeZones(project: Project, size: Video): Project {
  let styles = project.styles;
  for (const item of project.items) {
    const style = styles[item.style];
    if (!style) continue;

    // A one-pixel widget keeps its original points for restoring the frame.
    const path = item.scene === blank ? onLine(item, size) : item;
    const next = migrate(path, style, size);
    if (next === style) continue;

    if (styles === project.styles) styles = { ...styles };
    styles[item.style] = next;
  }

  return styles === project.styles ? project : { ...project, styles };
}

function changeSeam(original: Style, existing: NonNullable<Style["dividers"]>, closed: boolean) {
  const internal = existing.cuts.filter((n) => n > 0).sort((a, b) => a - b);
  const patches = original.effect.segmentOverrides;
  const rows = intervals(existing);
  const same =
    JSON.stringify(patches?.[0] ?? {}) === JSON.stringify(patches?.[rows.length - 1] ?? {});
  const join = closed && existing.splitSeam && same;
  const next = repartition(original, closed, closed && !join ? [0, ...internal] : internal, rows);
  if (!next.dividers) return next;

  // An open path has no divider at zero. Remember if that divider followed the first corner.
  const seam = existing.cuts.indexOf(0);
  if (!closed && seam < 0) next.dividers.splitSeam = true;
  if (!closed && existing.pins?.[seam] === 0) next.dividers.pinnedStart = true;
  if (existing.pins) {
    next.dividers.pins = next.dividers.cuts.map((c) =>
      c === 0 && existing.pinnedStart ? 0 : (existing.pins?.[existing.cuts.indexOf(c)] ?? -1),
    );
  }

  return next;
}
