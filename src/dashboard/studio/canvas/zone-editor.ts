import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { closedPath, type Placement, pathOf, type Style } from "../../../shared/scene/scene.js";
import type { Point2D } from "../../../shared/widget/schema.js";
import { cornerStops } from "../../../shared/zones/anchors.js";
import {
  type Dividers,
  intervals,
  moveDivider,
  removeZone,
  sideOf,
  splitCorners,
  splitZone,
} from "../../../shared/zones/dividers.js";
import { pieces, ruler } from "../../../shared/zones/zones.js";
import { selectZones, toggleZone } from "../../frame-selection.js";
import type { Studio } from "../use-studio.js";

type ZoneCommands = Pick<
  Studio,
  | "canvasSize"
  | "select"
  | "selection"
  | "change"
  | "update"
  | "project"
  | "id"
  | "scene"
  | "layout"
>;

export type ZoneControls = ZoneCommands &
  Pick<Studio, "item" | "style" | "partEvents" | "hoveredPart" | "setHoveredPart">;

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

export function zoneEditor(studio: ZoneCommands, item: Placement, style: Style) {
  const path = pathOf(item);
  const closed = closedPath(item);
  const metric = ruler(path, closed, studio.canvasSize);

  const dividers = style.dividers ?? { closed, cuts: [] };
  const rows = intervals(dividers);
  const stops = cornerStops(item, studio.canvasSize);
  const { cuts, percent } = dividers;

  const selection = studio.selection?.edit === "zones" ? studio.selection : null;
  const selected = selection?.zones ?? [];
  const active = new Set(selected);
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
    const former = new Set(cuts);
    const cut = next.dividers.cuts.findIndex((n) => !former.has(n));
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
    isSelected: (i: number) => active.has(i),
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
    pick,
    add,
    visible,
  };
}

export type ZoneEditor = ReturnType<typeof zoneEditor>;

function nearestWrap(stop: number, ref: number, closed: boolean) {
  if (!closed) return stop;
  return [stop - 1, stop, stop + 1].reduce((best, n) =>
    Math.abs(n - ref) < Math.abs(best - ref) ? n : best,
  );
}

function setPin(
  cuts: readonly number[],
  pins: readonly number[] | undefined,
  i: number,
  pin: number,
) {
  return cuts.map((_, j) => (j === i ? pin : (pins?.[j] ?? -1)));
}

function snapTarget(at: number, stops: number[], closed: boolean, snap: number) {
  if (snap <= 0) return { pin: -1, target: at };

  const wrapped = closed ? ((at % 1) + 1) % 1 : at;
  let pin = -1;
  let bestDist = snap;

  stops.forEach((n, idx) => {
    if (n < 0) return;

    const diff = closed
      ? Math.min(Math.abs(n - wrapped), Math.abs(n - wrapped - 1), Math.abs(n - wrapped + 1))
      : Math.abs(n - at);
    if (diff <= bestDist) {
      bestDist = diff;
      pin = idx;
    }
  });

  const stop = stops[pin];
  if (stop === undefined || stop < 0) return { pin: -1, target: at };
  return { pin, target: nearestWrap(stop, at, closed) };
}

function boundaryActions(
  studio: ZoneCommands,
  item: Placement,
  style: Style,
  dividers: Dividers,
  stops: number[],
  pick: (id?: number) => void,
) {
  const { cuts, closed } = dividers;

  function move(i: number, at: number, commit = true, snap = 0, minimum?: number) {
    const { pin, target } = snapTarget(at, stops, closed, snap);
    const next = moveDivider(dividers, i, target, minimum);

    const snappedStop = stops[pin];
    if (
      pin >= 0 &&
      snappedStop !== undefined &&
      Math.abs((next.cuts[i] ?? -1) - snappedStop) < 1e-6
    ) {
      next.pins = setPin(cuts, dividers.pins, i, pin);
    }

    studio.change({ ...style, dividers: next }, commit);
  }

  function pin(i: number, point: number) {
    if (point < 0) {
      studio.change(
        { ...style, dividers: { ...dividers, pins: setPin(cuts, dividers.pins, i, -1) } },
        true,
      );
      return;
    }

    const stop = stops[point];
    if (stop === undefined || stop < 0) return;

    const next = moveDivider(dividers, i, nearestWrap(stop, cuts[i] ?? 0, closed));
    if (Math.abs((next.cuts[i] ?? -1) - stop) < 1e-6) {
      next.pins = setPin(cuts, dividers.pins, i, point);
    }

    studio.change({ ...style, dividers: next }, true);
  }

  return {
    move,
    pin,
    removeZone: (zoneIndex: number) => {
      const next = removeZone(style, zoneIndex);
      if (next === style) return;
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

function hideMerged(studio: ZoneCommands, item: Placement, next: Style) {
  const { project, scene, id, layout } = studio;
  studio.update({
    scene,
    id,
    layout,
    project: {
      ...project,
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
