import type { Video } from "../geometry/obs-geometry.js";
import { blank, closedPath, type Placement, type Project, type Style } from "../scene/scene.js";
import { onLine } from "../widget/layout.js";
import type { SegmentParams } from "../widget/schema.js";
import { anchored, cornerStops } from "./anchors.js";
import type { Zone } from "./zones.js";

export interface Dividers {
  cuts: number[];
  pins?: number[];
  splitSeam?: boolean;
  pinnedStart?: boolean;
  closed: boolean;
  percent?: boolean;
}

const wrap = (n: number) => n - Math.floor(n);

export function intervals({ cuts, closed }: Dividers): Zone[] {
  if (!cuts.length) return [];
  const starts = closed ? cuts : [0, ...cuts];
  return starts.map((start, i) => {
    const end = starts[i + 1] ?? (closed ? (starts[0] ?? 0) : 1);
    return { start, length: end - start + (end <= start ? 1 : 0) };
  });
}

export function sideOf(rows: Zone[], at: number) {
  return rows.findIndex(({ start, length }) => wrap(at - start) < length - 1e-10);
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
  cuts.splice(i + Number(closed), 0, wrap(zone.start + zone.length / 2));
  const owners = rows.map((_, index) => index);
  owners.splice(i, 0, i);
  const pins = current.pins?.slice();
  pins?.splice(i + Number(closed), 0, -1);
  return assign(style, { ...current, cuts, pins }, owners);
}

export function removeDivider(style: Style, index: number): Style {
  const d = style.dividers;
  if (!d || d.cuts[index] === undefined) return style;
  const owners = intervals(d).map((_, i) => i);
  // A divider starts the following zone. Removing it keeps the preceding style.
  owners.splice(index + Number(!d.closed), 1);
  if (owners.length === 1) {
    const previous = style.effect.segmentOverrides?.[owners[0] ?? 0];
    const base = style.effect.lighting;
    const effect = {
      ...style.effect,
      ...previous,
      lighting: base ? { ...base, ...previous?.lighting } : undefined,
    };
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
    cuts: cuts.map((n, i) => (i === index ? wrap(next) : n)),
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
    sideOf(rows, wrap(zone.start + zone.length / 2)),
  );
  return assign(style, dividers, owners);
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

export function syncProjectDividers(project: Project, size: Video): Project {
  let styles = project.styles;
  for (const item of project.items) {
    const style = styles[item.style];
    if (!style) continue;

    // A one-pixel widget keeps its original points for restoring the frame.
    const path = item.scene === blank ? onLine(item, size) : item;
    const next = syncStyleDividers(path, style, size);
    if (next === style) continue;

    if (styles === project.styles) styles = { ...styles };
    styles[item.style] = next;
  }

  return styles === project.styles ? project : { ...project, styles };
}
