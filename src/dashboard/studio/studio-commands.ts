import { needsContain } from "../../shared/geometry/contain.js";
import { rebaseCutouts } from "../../shared/geometry/cutouts.js";
import {
  circleBox,
  duplicateShape,
  preset,
  presetInBox,
  widgetPlacement,
} from "../../shared/geometry/decoration-shape.js";
import type { Video } from "../../shared/geometry/obs-geometry.js";
import {
  aspectOf,
  blank,
  changePlacement,
  closedPath,
  isEmptyShape,
  type Kind,
  needsArea,
  nextDecorationName,
  type Placement,
  type Project,
  place,
  prepareSource,
  pruneHidden,
  type Source,
  type Style,
  screen,
  sourceKey,
  styleFor,
  supportsZones,
  W,
} from "../../shared/scene/scene.js";
import type { WidgetLayout } from "../../shared/widget/layout.js";
import { isLayoutContained, lineEdge } from "../../shared/widget/layout.js";
import { cornerStops } from "../../shared/zones/anchors.js";
import { mapContourStyles, splitCorners } from "../../shared/zones/dividers.js";
import { selectContour } from "../frame-selection.js";
import type { useEditing } from "./use-editing.js";
import type { DocumentState, useHistory } from "./use-history.js";

type HistoryControls = Pick<ReturnType<typeof useHistory>, "doc" | "update">;

type Editing = Pick<ReturnType<typeof useEditing>, "cancel" | "select">;

function initialShapeGeometry(
  shape: "line" | "rectangle" | "circle" | "custom",
  size: { width: number; height: number },
  dest?: Source,
): Partial<Placement> {
  if (shape === "custom")
    return dest && dest.id !== "screen" ? presetInBox("rectangle", dest.box, size) : {};
  const base =
    dest && dest.id !== "screen" ? presetInBox(shape, dest.box, size) : preset(shape, size);
  return shape === "circle" ? { ...base, lockRatio: true } : base;
}

export function splitAtCornersIfSupported(
  base: Style,
  item: Placement,
  size: { width: number; height: number },
) {
  if (!supportsZones(base) || base.dividers) return base;
  const stops = cornerStops(item, size);
  return stops.filter((n) => n >= 0).length >= 2 ? splitCorners(base, true, stops) : base;
}

function insertPlacement(items: Placement[], next: Placement, shared: Placement) {
  return isEmptyShape(shared)
    ? items.map((p) => (p.id === shared.id ? next : p))
    : [...items, next];
}

function copySharedGeometry(next: Placement, shared: Placement) {
  Object.assign(next, {
    aspect: shared.aspect ?? next.aspect,
    pointShape: shared.pointShape,
    points: shared.points,
    contour: shared.contour,
    closed: shared.closed,
    rounding: shared.rounding,
    corners: shared.corners,
    curves: shared.curves,
    rotation: shared.rotation,
    rotationBase: shared.rotationBase,
    lockRatio: shared.lockRatio,
    joinAnchor: shared.joinAnchor,
    level: shared.level,
    contain: shared.contain,
  });
}

function clonePlacement(
  source: Placement,
  kind: Kind,
  existing: Placement[],
  styles: Project["styles"],
  contour?: string,
) {
  const id = crypto.randomUUID();
  const copy = duplicateShape(source, id);
  if (contour) copy.contour = contour;
  if (!copy.name) {
    const autoName = nextDecorationName(kind, existing, styles, source.scene, source.target);
    if (autoName) copy.name = autoName;
  }

  return copy;
}

function buildGroupCopies(project: Project, group: Placement[]) {
  const contour = crypto.randomUUID();
  const styles = { ...project.styles };
  const copies: Placement[] = [];

  for (const source of group) {
    if (isEmptyShape(source)) {
      const copy = duplicateShape(source, crypto.randomUUID());
      copy.style = "";
      copy.contour = contour;
      copies.push(copy);
      continue;
    }

    const style = project.styles[source.style];
    if (!style) continue;

    const copy = clonePlacement(source, style.kind, [...project.items, ...copies], styles, contour);
    styles[copy.id] = structuredClone(style);
    copies.push(copy);
  }

  return { copies, styles };
}

function removeGroupFromDoc(doc: DocumentState, group: Placement[]): DocumentState {
  const { project } = doc;
  const removed = new Set(group.map((entry) => entry.id));
  const remaining = project.items.filter((entry) => !removed.has(entry.id));
  const usedStyles = new Set(remaining.map((entry) => entry.style));
  const styles = Object.fromEntries(
    Object.entries(project.styles).filter(([key]) => usedStyles.has(key)),
  );
  const nextId = removed.has(doc.id)
    ? (remaining.find((entry) => entry.scene === doc.scene && !isEmptyShape(entry))?.id ?? "")
    : doc.id;

  return { ...doc, id: nextId, project: pruneHidden({ ...project, items: remaining, styles }) };
}

function pointCenter(items: Placement[], target: Source): number {
  const occupied = items.flatMap((item) =>
    item.pointShape && sourceKey(item.target) === sourceKey(target) ? [item.pointShape] : [],
  );
  return (
    [50, 60, 40, 70, 30, 80, 20, 90, 10].find((x) =>
      occupied.every((p) => Math.hypot(p.x - x, p.y - 50) >= 5),
    ) ?? 50
  );
}

export type NewShape = "point" | "line" | "rectangle" | "circle" | "custom";

function buildShapeEntry(
  doc: DocumentState,
  shape: NewShape,
  kind: Kind,
  dest: Source,
  items: Placement[],
  sources: Source[] | undefined,
  canvasSize: { width: number; height: number },
) {
  const { scene, project } = doc;
  const id = crypto.randomUUID();
  const size = doc.layout?.size ?? canvasSize;
  const target = scene === blank ? screen : prepareSource(dest, items);
  const base = place(kind, scene, target, id, id, sources);

  const autoName = nextDecorationName(kind, project.items, project.styles, scene, base.target);
  if (shape === "point") {
    base.name = autoName;
    base.contour = id;
    base.aspect = aspectOf(size);
    base.pointShape = {
      x: pointCenter(items, target),
      y: 50,
    };
    return { id, next: base, nextStyle: styleFor(kind) };
  }

  const next: Placement = {
    ...(scene === blank ? widgetPlacement(base, items) : base),
    ...initialShapeGeometry(
      shape === "custom" && needsArea(kind) ? "rectangle" : shape,
      size,
      scene === blank ? undefined : dest,
    ),
    contour: id,
    aspect: aspectOf(size),
    ...(autoName ? { name: autoName } : undefined),
  };
  const nextStyle =
    shape === "rectangle" ? splitAtCornersIfSupported(styleFor(kind), next, size) : styleFor(kind);

  return { id, next, nextStyle };
}

export function drawingCommands(
  { doc, update }: HistoryControls,
  editing: Editing,
  items: Placement[],
  sources: Source[] | undefined,
  canvasSize: { width: number; height: number },
) {
  const { cancel } = editing;
  const { scene, project } = doc;

  function attach(shared: Placement, k: Kind) {
    if (needsArea(k) && !closedPath(shared)) return;
    const id = crypto.randomUUID();
    const next = place(k, scene, shared.target, id, id, sources);
    next.offset = 0;
    const autoName = nextDecorationName(k, project.items, project.styles, scene, next.target);
    if (autoName) next.name = autoName;
    if (doc.layout) next.aspect = aspectOf(doc.layout.size);
    copySharedGeometry(next, shared);

    const baseStyle = styleFor(k);
    const nextStyle = closedPath(next)
      ? splitAtCornersIfSupported(baseStyle, next, doc.layout?.size ?? canvasSize)
      : baseStyle;

    update({
      scene,
      id,
      project: {
        ...project,
        items: insertPlacement(project.items, next, shared),
        styles: { ...project.styles, [id]: nextStyle },
      },
    });
    cancel();
  }

  function addShape(shape: NewShape, kind: Kind = "lights", dest: Source = screen) {
    if (needsArea(kind) && (shape === "point" || shape === "line")) return;

    const { id, next, nextStyle } = buildShapeEntry(
      doc,
      shape,
      kind,
      dest,
      items,
      sources,
      canvasSize,
    );

    update({
      scene,
      id,
      project: {
        ...project,
        items: [...project.items, next],
        styles: { ...project.styles, [id]: nextStyle },
      },
    });

    cancel();
    if (shape === "custom") editing.select(selectContour(id));
  }

  return { addShape, attach };
}

export function styleCommands(
  { doc, update }: HistoryControls,
  item: Placement | undefined,
  size: Video,
) {
  const { project } = doc;

  return {
    patch(p: Placement, delta: Partial<Placement>, record = true, nextStyle?: Style) {
      const items = changePlacement(project.items, p, delta);
      if ("curves" in delta && delta.points === p.points) {
        for (const [i, next] of items.entries()) {
          const before = project.items[i];
          if (before && before.curves !== next.curves) items[i] = rebaseCutouts(before, next, size);
        }
      }

      const changed = { ...project, items };
      const next = nextStyle
        ? mapContourStyles(changed, (entry, style) => (entry.id === p.id ? nextStyle : style))
        : changed;
      update({ ...doc, project: next }, record);
    },
    patchGroup(group: Placement[], delta: Partial<Placement>) {
      if (!group.length) return;
      const ids = new Set(group.map((entry) => entry.id));
      const items = project.items.map((entry) =>
        ids.has(entry.id) ? { ...entry, ...delta } : entry,
      );
      update({ ...doc, project: { ...project, items } });
    },
    change(style: Style, record = true) {
      if (item)
        update(
          { ...doc, project: { ...project, styles: { ...project.styles, [item.style]: style } } },
          record,
        );
    },
    duplicate(source: Placement) {
      const style = project.styles[source.style];
      if (!style) return;

      const copy = clonePlacement(source, style.kind, project.items, project.styles);
      update({
        ...doc,
        id: copy.id,
        project: {
          ...project,
          items: [...project.items, copy],
          styles: { ...project.styles, [copy.id]: structuredClone(style) },
        },
      });
    },
    duplicateGroup(group: Placement[]) {
      if (!group.length) return;

      const { copies, styles } = buildGroupCopies(project, group);
      if (!copies.length) return;

      const firstSelectable = copies.find((entry) => !isEmptyShape(entry));
      update({
        ...doc,
        id: firstSelectable?.id ?? doc.id,
        project: { ...project, items: [...project.items, ...copies], styles },
      });
    },
    removeGroup(group: Placement[]) {
      if (group.length) update(removeGroupFromDoc(doc, group));
    },
  };
}

export function resizeCircles(
  project: Project,
  layout: WidgetLayout | undefined,
  next: WidgetLayout,
): Project {
  if (!layout || layout.size === next.size || lineEdge(next.size)) return project;

  const items = project.items.map((item) => {
    if (item.contour) return { ...item, aspect: aspectOf(next.size), rotationBase: undefined };
    if (item.target.shape !== "round") return item;
    const diameter = (item.target.box[2] * layout.frameSize.width) / W;
    const box = circleBox(next.size, Math.min(diameter, next.size.width, next.size.height));
    return { ...item, target: { ...item.target, box } };
  });

  return { ...project, items };
}

export function willContainAdjust(
  project: Project,
  layout: WidgetLayout,
  next: WidgetLayout,
): boolean {
  if (!isLayoutContained(next)) return false;
  return needsContain(resizeCircles(project, layout, next), next.size);
}
