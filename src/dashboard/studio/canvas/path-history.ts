import { refreshSmoothCurves, remapCurves } from "../../../shared/geometry/bezier.js";
import { remapCorners } from "../../../shared/geometry/corners.js";
import { rebaseCutouts } from "../../../shared/geometry/cutouts.js";
import { joinAnchor, pathVertices, remapSections } from "../../../shared/geometry/path-edit.js";
import {
  bounds,
  changePlacement,
  closedPath,
  custom,
  H,
  type Placement,
  pathOf,
  sourceKey,
  W,
} from "../../../shared/scene/scene.js";
import type { Point2D } from "../../../shared/widget/schema.js";
import {
  activeSelection,
  type FrameSelection,
  isPointEditing,
  zoneCount,
} from "../../frame-selection.js";
import type { DocumentState } from "../use-history.js";

function partCount(doc: DocumentState, selection: FrameSelection) {
  const item = doc.project.items.find((entry) => entry.id === selection.trackId);
  if (!item || selection.edit === "contour") return item?.points?.length;
  const style = doc.project.styles[item.style];
  return style && zoneCount(style);
}

export function restoreFocus(
  current: DocumentState,
  saved: DocumentState,
  active: FrameSelection | null,
  previous: FrameSelection | null,
) {
  if (current.scene !== saved.scene || !current.id) return { doc: saved, selection: previous };

  const item = saved.project.items.find(
    (entry) => entry.id === current.id && entry.scene === current.scene,
  );
  const style = item && saved.project.styles[item.style];
  if (!item || !style) return { doc: saved, selection: previous };

  const doc = current.id === saved.id ? saved : { ...saved, id: current.id };
  // Indices can shift on insertion or deletion. Ordinary edits keep the user's later selection.
  const restoreIndices =
    active &&
    previous?.trackId === current.id &&
    active.edit === previous.edit &&
    isPointEditing(active) === isPointEditing(previous) &&
    partCount(current, active) !== partCount(saved, active);

  return { doc, selection: activeSelection(restoreIndices ? previous : active, item, style) };
}

function sameTarget(current: DocumentState, next: DocumentState) {
  if (current.scene !== next.scene || current.id !== next.id) return false;

  const before = current.project.items.find((i) => i.id === current.id);
  const after = next.project.items.find((i) => i.id === next.id);

  if (!before || !after || before.edge !== after.edge) return false;
  return sourceKey(before.target) === sourceKey(after.target);
}

export function historyStep(
  step: (redo?: boolean) => { doc: DocumentState; selection: FrameSelection | null } | undefined,
  current: DocumentState,
  cancel: () => void,
  select: (next: FrameSelection | null) => void,
) {
  return (forward = false) => {
    const entry = step(forward);
    if (!entry) return;

    if (!sameTarget(current, entry.doc)) cancel();
    select(entry.selection);

    return entry.doc.scene;
  };
}

function pathStyles(doc: DocumentState, item: Placement, before: Point2D[], points: Point2D[]) {
  if (points.length === before.length) return doc.project.styles;

  const { project } = doc;
  const styles = { ...project.styles };

  for (const placement of project.items) {
    if (placement.id !== doc.id && (!item.contour || placement.contour !== item.contour)) continue;
    if (placement.scene !== doc.scene || sourceKey(placement.target) !== sourceKey(item.target))
      continue;
    const style = project.styles[placement.style];
    const overrides = style?.effect.segmentOverrides;
    if (style?.dividers?.pins) {
      const pins = remapPins(style.dividers.pins, before, points);
      styles[placement.style] = { ...style, dividers: { ...style.dividers, pins } };
      continue;
    }

    if (!style || style.dividers || !overrides) continue;

    const segmentOverrides = remapSections(overrides, before, points);
    styles[placement.style] = { ...style, effect: { ...style.effect, segmentOverrides } };
  }

  return styles;
}

export function editPath(
  doc: DocumentState,
  item: Placement | undefined,
  points: Point2D[],
  closed = item?.closed ?? (item ? closedPath(item) : undefined),
): DocumentState {
  if (!item) return doc;
  const previousPoints = item.points ?? pathOf(item);
  const previousClosed = item.points ? !!item.closed : closedPath(item);
  const { project } = doc;
  const loop = !!closed && points.length >= 3;
  const split = previousClosed && !loop && points.length === previousPoints.length + 1;
  const anchor = split ? "start" : joinAnchor(previousPoints, points, item.joinAnchor);
  const styles = pathStyles(
    doc,
    item,
    pathVertices(previousPoints, previousClosed),
    pathVertices(points, loop),
  );
  const target =
    !doc.layout && custom(item.target) ? { ...item.target, box: bounds(points) } : item.target;
  const corners = remapCorners(item.corners, previousPoints, points, {
    closed: previousClosed,
    rounding: item.rounding,
    seam: loop !== previousClosed,
  });
  const curves = refreshSmoothCurves(
    remapCurves(item.curves, previousPoints, points, previousClosed, loop !== previousClosed),
    points,
    loop,
  );
  const delta = {
    pointShape: undefined,
    curves,
    points,
    target,
    closed: loop,
    joinAnchor: loop ? undefined : anchor,
    corners,
  };
  const size = doc.layout?.size ?? { width: W * (item.aspect ?? 1), height: H };
  const items = changePlacement(project.items, item, delta).map((next, i) => {
    const before = project.items[i];
    return before && before.points !== next.points ? rebaseCutouts(before, next, size) : next;
  });
  return { ...doc, project: { styles, items } };
}

function remapPins(values: number[], before: Point2D[], points: Point2D[]) {
  const longer = before.length > points.length ? before : points;
  const shorter = longer === before ? points : before;
  const at = longer.findIndex(([x, y], i) => x !== shorter[i]?.[0] || y !== shorter[i]?.[1]);
  const delta = points.length - before.length;
  const pins = values.map((pin) => (pin < at ? pin : pin === at && delta < 0 ? -1 : pin + delta));
  return pins;
}
