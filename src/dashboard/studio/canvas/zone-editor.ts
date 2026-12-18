import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { insidePolygon } from "../../../shared/geometry/picking.js";
import { closedPath, type Placement, pathOf, type Style } from "../../../shared/scene/scene.js";
import type { Point2D } from "../../../shared/widget/schema.js";
import { cornerStops } from "../../../shared/zones/anchors.js";
import {
  intervals,
  moveDivider,
  removeDivider,
  sideOf,
  splitCorners,
  splitZone,
} from "../../../shared/zones/dividers.js";
import { pieces, ruler } from "../../../shared/zones/zones.js";
import { selectZones, toggleZone } from "../../frame-selection.js";
import type { Studio } from "../use-studio.js";

function isZoneCustomized(style: Style, i: number) {
  const local = style.effect.segmentOverrides?.[i];
  return Boolean(local && Object.keys(local).some((k) => k !== "visible"));
}

function clearZoneStyle(style: Style, indices: number[]): Style | null {
  const overrides = style.effect.segmentOverrides;
  if (!overrides) return null;
  const next = { ...overrides };
  for (const i of indices) {
    if (next[i]?.visible === false) next[i] = { visible: false };
    else delete next[i];
  }

  return { ...style, effect: { ...style.effect, segmentOverrides: next } };
}

export interface OverflowZones {
  down: number[];
  up: number[];
  sag: number[];
  count: number;
}

function outsideBothSides(x: number, y: number, eps: number, poly: Point2D[]) {
  return !insidePolygon([x - eps, y], poly) && !insidePolygon([x + eps, y], poly);
}

function edgeOverflow(a: Point2D, b: Point2D, poly: Point2D[], eps: number) {
  const dx = b[0] - a[0];
  const len = Math.hypot(dx, b[1] - a[1]);
  if (len < 1e-4) return { down: false, up: false, sag: false };

  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;

  if (Math.abs(dx) / len > 0.05) {
    const down = !insidePolygon([mx, my + eps], poly);
    const up = !insidePolygon([mx, my - eps], poly);

    return { down, up, sag: down };
  }

  return {
    down: outsideBothSides(mx, Math.max(a[1], b[1]) + eps, eps, poly),
    up: outsideBothSides(mx, Math.min(a[1], b[1]) - eps, eps, poly),
    sag: false,
  };
}

function zoneOverflow(pts: Point2D[], poly: Point2D[], eps: number) {
  let down = false;
  let up = false;
  let sag = false;

  for (let k = 0; k + 1 < pts.length; k++) {
    const a = pts[k];
    const b = pts[k + 1];
    if (!a || !b) continue;

    const hit = edgeOverflow(a, b, poly, eps);
    if (hit.down) down = true;
    if (hit.up) up = true;
    if (hit.sag) sag = true;
  }

  return { down, up, sag };
}

export function overflowZonesOf(
  item: Placement,
  style: Style,
  size: Video,
): OverflowZones | undefined {
  const closed = closedPath(item);
  const dividers = style.dividers;
  if (!closed || !dividers?.cuts.length) return;

  const path = pathOf(item);
  const metric = ruler(path, closed, size);
  if (!metric.total) return;

  const rows = intervals(dividers);
  if (rows.length < 2) return;

  const ys = path.map(([, y]) => y);
  const span = Math.max(...ys) - Math.min(...ys);
  if (span < 1) return;

  const eps = Math.max(0.5, span * 0.005);
  const down: number[] = [];
  const up: number[] = [];
  const sag: number[] = [];

  for (const [i, range] of rows.entries()) {
    const pts = pieces(range, 1, closed).flatMap(([a, b]) =>
      metric.slice([a * metric.total, b * metric.total]),
    );
    if (pts.length < 2) continue;

    const hit = zoneOverflow(pts, path, eps);
    if (hit.down) down.push(i);
    if (hit.up) up.push(i);
    if (hit.sag) sag.push(i);
  }

  return { down, up, sag, count: rows.length };
}

export function zoneAt(item: Placement, style: Style, size: Video, pos: Point2D) {
  if (!style.dividers) return;
  const metric = ruler(pathOf(item), closedPath(item), size);
  if (!metric.total) return;
  const i = sideOf(
    intervals(style.dividers),
    Math.min(1 - 1e-8, metric.nearest(pos) / metric.total),
  );
  return i < 0 ? undefined : i;
}

export function zoneEditor(studio: Studio, item: Placement, style: Style) {
  const path = pathOf(item);
  const closed = closedPath(item);
  const metric = ruler(path, closed, studio.canvasSize);
  const dividers = style.dividers ?? { closed, cuts: [] };
  const rows = intervals(dividers);
  const stops = cornerStops(item, studio.canvasSize);
  const { cuts, percent } = dividers;
  const selection = studio.selection?.edit === "zones" ? studio.selection : null;
  const selected = selection?.zones ?? [];
  const units = percent && metric.total ? 100 : metric.total;

  function pick(id?: number, shift = false) {
    if (shift && id !== undefined) {
      const next = toggleZone(selection, item.id, id);
      const count = next.edit === "zones" ? next.zones.length : 0;
      return studio.select(count === 0 || count >= rows.length ? null : next);
    }

    if (id === undefined) return studio.select(null);
    studio.select(selectZones(item.id, [id], true));
  }

  function add(index?: number) {
    const targets = index === undefined ? selected : [index];
    const next =
      targets.length > 1
        ? [...targets].sort((a, b) => b - a).reduce((s, i) => splitZone(s, closed, i), style)
        : splitZone(style, closed, targets[0]);
    if (next === style || !next.dividers) return;
    studio.change(next);
    const nextCount = intervals(next.dividers).length;
    const cut = next.dividers.cuts.findIndex((n) => !cuts.includes(n));
    const nextZone = index !== undefined ? Math.min(index + 1, nextCount - 1) : Math.max(cut, 0);
    studio.select(selectZones(item.id, [nextZone], true));
  }

  const visible = (i: number) =>
    (rows[i] ? pieces(rows[i], 1, closed) : []).map(([a, b]) =>
      metric.slice([a * metric.total, b * metric.total]),
    );

  return {
    metric,
    width: studio.canvasSize.width,
    ...boundaryActions(studio, item, style, dividers, stops, pick),
    closed,
    rows,
    cuts,
    stops,
    pins: dividers.pins ?? [],
    selected,
    label: (i: number) => `Segment ${i + 1}`,
    customized: (i: number) => isZoneCustomized(style, i),
    hasCustom: selected.some((i) => isZoneCustomized(style, i)),
    resetStyle: () => {
      const next = clearZoneStyle(style, selected);
      if (next) studio.change(next, true);
    },
    path,
    editing: selection?.boundaries ?? false,
    boundaries: (i: number) => boundaryIndices(i, cuts.length, closed),
    units,
    unit: percent ? "%" : "px",
    pick,
    add,
    visible,
  };
}

export type ZoneEditor = ReturnType<typeof zoneEditor>;

function boundaryActions(
  studio: Studio,
  item: Placement,
  style: Style,
  dividers: import("../../../shared/zones/dividers.js").Dividers,
  stops: number[],
  pick: (id?: number) => void,
) {
  const { cuts, closed } = dividers;
  function move(i: number, at: number, commit = true, snap = 0, minimum?: number) {
    const pin = snap > 0 ? stops.findIndex((n) => n >= 0 && Math.abs(n - at) <= snap) : -1;
    const next = moveDivider(dividers, i, stops[pin] ?? at, minimum);
    if (pin >= 0 && next.cuts[i] === stops[pin]) {
      next.pins = cuts.map((_, j) => (i === j ? pin : (dividers.pins?.[j] ?? -1)));
    }

    studio.change({ ...style, dividers: next }, commit);
  }

  function pin(i: number, point: number) {
    if (point < 0) {
      const pins = cuts.map((_, j) => (j === i ? -1 : (dividers.pins?.[j] ?? -1)));
      studio.change({ ...style, dividers: { ...dividers, pins } }, true);
      return;
    }

    const stop = stops[point];
    if (stop === undefined || stop < 0) return;
    const current = cuts[i] ?? 0;
    const target = closed
      ? [stop - 1, stop, stop + 1].reduce((best, n) =>
          Math.abs(n - current) < Math.abs(best - current) ? n : best,
        )
      : stop;
    const next = moveDivider(dividers, i, target);
    if (Math.abs((next.cuts[i] ?? -1) - stop) < 1e-6) {
      next.pins = cuts.map((_, j) => (i === j ? point : (dividers.pins?.[j] ?? -1)));
    }

    studio.change({ ...style, dividers: next }, true);
  }

  return {
    move,
    pin,
    removeZone: (zoneIndex: number) => {
      const { start, end } = boundaryIndices(zoneIndex, cuts.length, closed);
      const cut = start ?? end;
      if (cut === undefined) return;
      const next = removeDivider(style, cut);
      if (!next.dividers && next.effect.visible === false) hideMerged(studio, item, next);
      else studio.change(next);
      const count = next.dividers ? intervals(next.dividers).length : 0;
      studio.select(count ? selectZones(item.id, [Math.min(zoneIndex, count - 1)], true) : null);
    },
    split: () => {
      studio.change(splitCorners(style, closed, stops));
      pick();
    },
    mergeAll: () => {
      studio.change({
        ...style,
        dividers: undefined,
        effect: { ...style.effect, segmentOverrides: undefined },
      });
      studio.select(null);
    },
    hasCorners: stops.filter((n) => n >= 0).length >= (closed ? 2 : 1),
    hidden: (i: number) => style.effect.segmentOverrides?.[i]?.visible === false,
    toggle: (i: number) => {
      const overrides = { ...style.effect.segmentOverrides };
      const current = { ...overrides[i] };
      if (current.visible === false) delete current.visible;
      else current.visible = false;
      overrides[i] = current;
      studio.change({ ...style, effect: { ...style.effect, segmentOverrides: overrides } });
    },
  };
}

function hideMerged(studio: Studio, item: Placement, next: Style) {
  const { project, scene, id, layout } = studio;
  studio.update({
    scene,
    id,
    layout,
    project: {
      items: project.items.map((p) => (p.id === item.id ? { ...p, hidden: true } : p)),
      styles: {
        ...project.styles,
        [item.style]: { ...next, effect: { ...next.effect, visible: true } },
      },
    },
  });
}

function boundaryIndices(index: number, count: number, closed: boolean) {
  const start = closed ? index : index - 1;
  const end = closed ? (index + 1) % count : index;
  return { start: start < 0 ? undefined : start, end: end >= count ? undefined : end };
}
