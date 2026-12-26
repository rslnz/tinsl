import type { Video } from "../geometry/obs-geometry.js";
import { blank, closedPath, type Placement, type Project, type Style } from "../scene/scene.js";
import { onLine } from "../widget/layout.js";
import { lightSectionParams } from "../widget/light-mounting.js";
import { type DecorEffect, isLightsEffect, type SegmentParams } from "../widget/schema.js";
import { anchored, cornerStops, wrapUnit } from "./anchors.js";
import type { Zone } from "./zones.js";

export interface Dividers {
  cuts: number[];
  pins?: number[];
  splitSeam?: boolean;
  pinnedStart?: boolean;
  closed: boolean;
  percent?: boolean;
}

export function intervals({ cuts, closed }: Dividers): Zone[] {
  if (!cuts.length) return [];
  const starts = closed ? cuts : [0, ...cuts];
  return starts.map((start, i) => {
    const end = starts[i + 1] ?? (closed ? (starts[0] ?? 0) : 1);
    return { start, length: end - start + (end <= start ? 1 : 0) };
  });
}

export function sideOf(rows: Zone[], at: number) {
  return rows.findIndex(({ start, length }) => wrapUnit(at - start) < length - 1e-10);
}

function assign(style: Style, dividers: Dividers, owners: number[]): Style {
  const segmentOverrides: Record<number, SegmentParams> = {};
  owners.forEach((old, i) => {
    const patch = style.effect.segmentOverrides?.[old];
    if (patch) segmentOverrides[i] = patch;
  });
  return { ...style, dividers, effect: { ...style.effect, segmentOverrides } };
}

export function splitZone(style: Style, closed: boolean, selected?: number) {
  const current = style.dividers ?? { cuts: [], closed };
  const rows = intervals(current);
  if (!rows.length)
    return assign(style, { ...current, closed, cuts: closed ? [0, 0.5] : [0.5] }, []);
  const longest = rows.reduce((a, b) => (a.length >= b.length ? a : b));
  const i = selected ?? rows.indexOf(longest);
  const zone = rows[i];
  if (!zone || zone.length < 0.000002) return style;
  const cuts = current.cuts.slice();
  cuts.splice(i + Number(closed), 0, wrapUnit(zone.start + zone.length / 2));
  const owners = rows.map((_, index) => index);
  owners.splice(i, 0, i);
  const pins = current.pins?.slice();
  pins?.splice(i + Number(closed), 0, -1);
  return assign(style, { ...current, cuts, pins }, owners);
}

export function segmentEffect(effect: DecorEffect, patch?: SegmentParams): DecorEffect {
  if (!patch) return { ...effect };
  const fields = isLightsEffect(effect) ? lightSectionParams(effect, patch) : patch;
  return {
    ...effect,
    ...fields,
    neon: effect.neon ? { ...effect.neon, ...patch.neon } : undefined,
    lighting: effect.lighting ? { ...effect.lighting, ...patch.lighting } : undefined,
  };
}

export function removeZone(style: Style, zone: number): Style {
  const d = style.dividers;
  if (!d || !Number.isInteger(zone) || zone < 0 || zone >= d.cuts.length + Number(!d.closed))
    return style;
  // The first open zone has no starting divider. Drop its end while
  // inheriting the following zone, including that zone's visibility.
  const cut = d.closed ? zone : Math.max(0, zone - 1);
  return mergeAt(style, cut, zone);
}

export function removeDivider(style: Style, index: number): Style {
  return mergeAt(style, index, index + Number(!style.dividers?.closed));
}

function mergeAt(style: Style, index: number, discarded: number): Style {
  const d = style.dividers;
  if (!d || d.cuts[index] === undefined) return style;
  const owners = intervals(d).map((_, i) => i);
  owners.splice(discarded, 1);
  if (owners.length === 1) {
    const previous = style.effect.segmentOverrides?.[owners[0] ?? 0];
    const effect = segmentEffect(style.effect, previous);
    delete effect.segmentOverrides;
    const next = { ...style, effect };
    delete next.dividers;
    return next;
  }

  return assign(
    style,
    {
      ...d,
      pins: d.pins?.filter((_, i) => i !== index),
      cuts: d.cuts.filter((_, i) => i !== index),
    },
    owners,
  );
}

export function moveDivider(d: Dividers, index: number, value: number, minimum = 0.000001) {
  const { cuts, closed } = d;
  const current = cuts[index];
  if (current === undefined || !Number.isFinite(value)) return d;
  const left = cuts.at(index - 1) ?? 0,
    right = cuts[(index + 1) % cuts.length] ?? 1;
  const min = !closed && index === 0 ? 0 : left - Number(left >= current);
  const max = !closed && index === cuts.length - 1 ? 1 : right + Number(right <= current);
  // A short existing zone must not jump on the first drag event.
  const low = min + Math.min(minimum, current - min);
  const high = max - Math.min(minimum, max - current);
  const candidate = closed
    ? ([value - 1, value, value + 1].find((v) => v >= low && v <= high) ?? value)
    : value;
  const next = Math.max(low, Math.min(high, candidate));
  return {
    ...d,
    pins: d.pins?.map((n, i) => (i === index ? -1 : n)),
    cuts: cuts.map((n, i) => (i === index ? wrapUnit(next) : n)),
  };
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

function repartition(style: Style, closed: boolean, cuts: number[], rows: Zone[]) {
  const dividers = { closed, cuts, percent: style.dividers?.percent };
  const owners = intervals(dividers).map((zone) =>
    sideOf(rows, wrapUnit(zone.start + zone.length / 2)),
  );
  return assign(style, dividers, owners);
}

function changeSeam(original: Style, existing: NonNullable<Style["dividers"]>, closed: boolean) {
  const internal = existing.cuts.filter((n) => n > 0).sort((a, b) => a - b);
  const patches = original.effect.segmentOverrides;
  const rows = intervals(existing);
  const same =
    JSON.stringify(patches?.[0] ?? {}) === JSON.stringify(patches?.[rows.length - 1] ?? {});
  const join = closed && internal.length > 1 && existing.splitSeam && same;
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

function syncStyleDividers(item: Placement, original: Style, size: Video): Style {
  const existing = original.dividers;
  if (!existing) return original;

  const closed = closedPath(item);
  if (existing.closed === closed) {
    if (!existing.pins) return original;
    const dividers = anchored(existing, cornerStops(item, size));
    return dividers.cuts.every((n, i) => Math.abs(n - (existing.cuts[i] ?? 0)) < 1e-9)
      ? original
      : { ...original, dividers };
  }

  return changeSeam(original, existing, closed);
}

function styleId(styles: Project["styles"], id: string) {
  let key = id;
  while (Object.hasOwn(styles, key)) key += "-local";
  return key;
}

function styleVariants(project: Project, resolve: (item: Placement, style: Style) => Style) {
  const changes = new Map<string, Map<string, { style: Style; indices: number[] }>>();
  for (const [i, item] of project.items.entries()) {
    const original = project.styles[item.style];
    if (!original) continue;
    const style = resolve(item, original);
    if (style === original) continue;
    const key = JSON.stringify([style.dividers, style.effect.segmentOverrides]);
    if (key === JSON.stringify([original.dividers, original.effect.segmentOverrides])) continue;
    const variants =
      changes.get(item.style) ?? new Map<string, { style: Style; indices: number[] }>();
    const variant = variants.get(key) ?? { style, indices: [] };
    variant.indices.push(i);
    variants.set(key, variant);
    changes.set(item.style, variants);
  }

  return changes;
}

// Keep links when all placements get the same remap. A different topology
// needs its own segment indices and must not overwrite other scenes.
export function mapContourStyles(
  project: Project,
  resolve: (item: Placement, style: Style) => Style,
): Project {
  const changes = styleVariants(project, resolve);
  if (!changes.size) return project;
  const styles = { ...project.styles };
  const replacements = new Map<number, string>();
  const counts = new Map<string, number>();
  for (const item of project.items) counts.set(item.style, (counts.get(item.style) ?? 0) + 1);
  for (const [id, variants] of changes) {
    let remaining = counts.get(id) ?? 0;
    for (const { style, indices } of variants.values()) {
      remaining -= indices.length;
      const key = remaining ? styleId(styles, id) : id;
      styles[key] = style;
      if (key !== id)
        indices.forEach((index) => {
          replacements.set(index, key);
        });
    }
  }

  const items = project.items.map((item, i) => {
    const style = replacements.get(i);
    return style ? { ...item, style } : item;
  });
  return { ...project, items, styles };
}

export function syncProjectDividers(project: Project, size: Video): Project {
  return mapContourStyles(project, (item, style) => {
    // A one-pixel widget keeps its original points for restoring the frame.
    const path = item.scene === blank ? onLine(item, size) : item;
    return syncStyleDividers(path, style, size);
  });
}
