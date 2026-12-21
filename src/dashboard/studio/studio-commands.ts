import { ellipse } from "../../shared/geometry/bezier.js";
import {
  circleBox,
  duplicateShape,
  widgetPlacement,
} from "../../shared/geometry/decoration-shape.js";
import {
  blank,
  changePlacement,
  closedPath,
  H,
  isEmptyShape,
  isWeather,
  type Kind,
  nextDecorationName,
  type Placement,
  type Project,
  pathOf,
  place,
  prepareSource,
  type Source,
  type Style,
  screen,
  sourceKey,
  styleFor,
  W,
} from "../../shared/scene/scene.js";
import { aspectOf, preset } from "../../shared/widget/contour.js";
import type { WidgetLayout } from "../../shared/widget/layout.js";
import { lineEdge } from "../../shared/widget/layout.js";
import { cornerStops } from "../../shared/zones/anchors.js";
import { splitCorners } from "../../shared/zones/dividers.js";
import { selectContour } from "../frame-selection.js";
import type { useEditing } from "./use-editing.js";
import type { DocumentState, useHistory } from "./use-history.js";

type HistoryControls = ReturnType<typeof useHistory>;

type Editing = ReturnType<typeof useEditing>;

function shapeInBox(
  shape: "line" | "rectangle" | "circle" | "custom",
  box: [number, number, number, number],
  size: { width: number; height: number },
): Partial<Placement> {
  const [bx, by, bw, bh] = box;
  if (shape === "line") {
    const cy = by + bh / 2;
    return {
      points: [
        [bx, cy],
        [bx + bw, cy],
      ],
      closed: false,
    };
  }

  if (shape === "circle") {
    const pxW = (bw / W) * size.width;
    const pxH = (bh / H) * size.height;
    const diameter = Math.min(pxW, pxH);
    const rw = ((diameter / size.width) * W) / 2;
    const rh = ((diameter / size.height) * H) / 2;
    const cx = bx + bw / 2;
    const cy = by + bh / 2;
    return { ...ellipse([cx - rw, cy - rh, rw * 2, rh * 2]), lockRatio: true };
  }

  return {
    points: [
      [bx, by],
      [bx + bw, by],
      [bx + bw, by + bh],
      [bx, by + bh],
    ],
    closed: true,
  };
}

function initialShapeGeometry(
  shape: "line" | "rectangle" | "circle" | "custom",
  size: { width: number; height: number },
  dest?: Source,
) {
  if (dest && dest.id !== "screen") return shapeInBox(shape, dest.box, size);
  if (shape === "circle") return { ...ellipse(circleBox(size)), lockRatio: true };
  if (shape === "rectangle") return preset("rectangle", size);
  if (shape === "line") return preset("line", size);
  return {};
}

function ensureObsContour(
  item: Placement,
  kind: Kind,
  canvasSize: { width: number; height: number },
  contain: boolean,
) {
  if (item.scene === blank) return;
  if (contain) item.contain = true;
  if (isWeather(kind) || item.points?.length) return;
  const closed = closedPath(item);
  item.points = pathOf(item);
  item.closed = closed;
  item.contour = item.id;
  item.aspect = aspectOf(canvasSize);
}

function splitAtCornersIfLights(
  kind: Kind,
  item: Placement,
  size: { width: number; height: number },
) {
  const base = styleFor(kind);
  if (kind !== "lights") return base;
  const stops = cornerStops(item, size);
  return stops.filter((n) => n >= 0).length >= 2 ? splitCorners(base, true, stops) : base;
}

function insertPlacement(items: Placement[], next: Placement, shared?: Placement) {
  return shared && isEmptyShape(shared)
    ? items.map((p) => (p.id === shared.id ? next : p))
    : [...items, next];
}

function copySharedGeometry(next: Placement, shared?: Placement) {
  if (!shared) return;
  Object.assign(next, {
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
    contain: shared.contain,
    level: shared.level,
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

  return { ...doc, id: nextId, project: { items: remaining, styles } };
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
  containFor: (src: Source) => boolean,
) {
  const { scene, project } = doc;
  const id = crypto.randomUUID();
  const size = doc.layout?.size ?? canvasSize;
  const target = scene === blank ? screen : prepareSource(dest, items);
  const base = place(kind, scene, target, id, id, sources);
  const sourceContain =
    scene !== blank &&
    (containFor(dest) ||
      items.some((entry) => sourceKey(entry.target) === sourceKey(dest) && entry.contain));

  const autoName = nextDecorationName(kind, project.items, project.styles, scene, base.target);
  if (shape === "point") {
    base.name = autoName;
    base.contour = id;
    base.aspect = aspectOf(size);
    base.pointShape = {
      x: pointCenter(items, target),
      y: 50,
    };
    if (sourceContain) base.contain = true;
    return { id, next: base, nextStyle: styleFor(kind) };
  }

  const next: Placement = {
    ...(scene === blank ? widgetPlacement(base, kind, items) : base),
    ...initialShapeGeometry(shape, size, scene === blank ? undefined : dest),
    contour: id,
    aspect: aspectOf(size),
    ...(autoName ? { name: autoName } : undefined),
    ...(sourceContain ? { contain: true } : undefined),
  };
  const nextStyle =
    shape === "rectangle" ? splitAtCornersIfLights(kind, next, size) : styleFor(kind);

  return { id, next, nextStyle };
}

export function drawingCommands(
  { doc, update }: HistoryControls,
  editing: Editing,
  items: Placement[],
  sources: Source[] | undefined,
  canvasSize: { width: number; height: number },
  containFor: (src: Source) => boolean,
) {
  const { focus, cancel } = editing;
  const { scene, project } = doc;

  function add(k: Kind, src: Source, shared?: Placement) {
    const id = crypto.randomUUID();
    const dest = prepareSource(src, items);
    const base = place(k, scene, dest, id, id, sources);
    const next = scene === blank ? widgetPlacement(base, k, items) : base;
    const autoName = nextDecorationName(k, project.items, project.styles, scene, next.target);
    if (autoName) next.name = autoName;
    ensureObsContour(next, k, canvasSize, containFor(dest));
    if (doc.layout) next.aspect = aspectOf(doc.layout.size);
    copySharedGeometry(next, shared);

    const baseStyle = styleFor(k);
    const nextStyle =
      k === "lights" && closedPath(next) && !baseStyle.dividers
        ? splitAtCornersIfLights(k, next, doc.layout?.size ?? canvasSize)
        : baseStyle;

    update({
      scene,
      id,
      project: {
        items: insertPlacement(project.items, next, shared),
        styles: { ...project.styles, [id]: nextStyle },
      },
    });
    cancel();
  }

  function addShape(shape: NewShape, kind: Kind = "lights", dest: Source = screen) {
    const { id, next, nextStyle } = buildShapeEntry(
      doc,
      shape,
      kind,
      dest,
      items,
      sources,
      canvasSize,
      containFor,
    );
    update({
      scene,
      id,
      project: { items: [...project.items, next], styles: { ...project.styles, [id]: nextStyle } },
    });
    cancel();
    if (shape === "custom") editing.select(selectContour(id));
  }

  return {
    add,
    addShape,
    pick: (src: Source) => focus("", src),
    attach: (item: Placement, kind: Kind) => add(kind, item.target, item),
  };
}

export function styleCommands({ doc, update }: HistoryControls, item: Placement | undefined) {
  const { project } = doc;

  return {
    patch(p: Placement, delta: Partial<Placement>, record = true, nextStyle?: Style) {
      const items = changePlacement(project.items, p, delta);
      const styles = nextStyle ? { ...project.styles, [p.style]: nextStyle } : project.styles;
      update({ ...doc, project: { ...project, items, styles } }, record);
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
        project: { items: [...project.items, ...copies], styles },
      });
    },
    removeGroup(group: Placement[]) {
      if (group.length) update(removeGroupFromDoc(doc, group));
    },
  };
}

export function resizeCircles(doc: DocumentState, next: WidgetLayout): Project {
  const { layout, project } = doc;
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
