import { useEffect, useMemo, useState } from "react";
import { ellipse } from "../../shared/bezier.js";
import { containProject, containProjectItems } from "../../shared/contain.js";
import { circleBox, duplicateShape, widgetPlacement } from "../../shared/decoration-shape.js";
import type { Point2D } from "../../shared/index.js";
import {
  blank,
  changePlacement,
  closedPath,
  custom,
  decorationName,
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
} from "../../shared/scene.js";
import { lineEdge, onLine } from "../../shared/standalone-frame.js";
import { aspectOf, preset } from "../../shared/widget-contour.js";
import type { WidgetLayout } from "../../shared/widget-layout.js";
import { cornerStops, splitCorners } from "../../shared/zone-anchors.js";
import { upgradeZones } from "../../shared/zone-migration.js";
import { selectContour } from "../frame-selection.js";
import { IconTrash, IconUndo } from "../ui/icons.js";
import { sameProject } from "./merge-published.js";
import { editPath } from "./path-history.js";
import { useScenes } from "./scene-context.js";
import type { Session } from "./session.js";
import s from "./studio.module.css";
import { useEditing } from "./use-editing.js";
import { type DocumentState, useHistory, type WorkspaceHistory } from "./use-history.js";
import { withStyle } from "./widget-copy.js";
import { useWidgetSave } from "./widget-storage.js";

function placementActions(
  doc: DocumentState,
  style: Style | undefined,
  update: (next: DocumentState) => void,
  cancel: () => void,
) {
  const { project } = doc;

  function copy(list: Placement[], linked: boolean) {
    if (!style) return;

    const styles = { ...project.styles };
    const added = list.map((p) => {
      if (linked) return p;

      styles[p.id] = style;
      return { ...p, style: p.id };
    });
    const first = added[0];
    if (!first) return;

    update({
      scene: first.scene,
      id: first.id,
      project: { styles, items: [...project.items, ...added] },
    });

    cancel();
  }

  function applyStyle(item: Placement, source: Style) {
    if (project.styles[item.style]?.kind !== source.kind) return;

    update({ ...doc, project: withStyle(project, item, source) });
  }

  return { copy, applyStyle };
}

function nextSelection(doc: DocumentState, removed: Placement, remaining: Placement[]) {
  if (doc.scene !== blank) return "";

  const selectable = remaining.filter((item) => !isEmptyShape(item));
  const index = doc.project.items.findIndex((item) => item.id === removed.id);
  return (selectable[index] ?? selectable.at(-1))?.id ?? "";
}

function useDeletion(
  doc: DocumentState,
  update: (d: DocumentState) => void,
  cancel: () => void,
  step: () => void,
  target: (src: Source) => void,
) {
  const [notice, show] = useState<{ project: Project; label: string } | null>(null);

  useEffect(() => {
    if (!notice) return;

    const timer = setTimeout(() => show(null), 5000);

    return () => clearTimeout(timer);
  }, [notice]);

  function remove(item: Placement) {
    const keepShape =
      Boolean(item.contour) &&
      item.suspended === undefined &&
      !isEmptyShape(item) &&
      !doc.project.items.some((p) => p.id !== item.id && p.contour === item.contour);
    const items = keepShape
      ? doc.project.items.map((p) =>
          p.id === item.id ? { ...p, style: "", name: undefined, hidden: false } : p,
        )
      : doc.project.items.filter((p) => p.id !== item.id);
    const styles = { ...doc.project.styles };
    const label = decorationName(item, doc.project);

    if (item.style && !items.some((p) => p.style === item.style)) delete styles[item.style];

    const project = { items, styles };

    const selected = doc.id === item.id;
    const id = selected ? nextSelection(doc, item, items) : doc.id;
    update({ ...doc, id, project });

    if (selected) {
      cancel();

      if (
        doc.scene !== blank &&
        (!custom(item.target) ||
          items.some(
            (p) => p.scene === doc.scene && sourceKey(item.target) === sourceKey(p.target),
          ))
      )
        target(item.target);
    }

    show({ project, label });
  }

  const message =
    notice && sameProject(notice.project, doc.project) ? (
      <div className={s.undoToast} role="status">
        <IconTrash size={15} />
        {notice.label} removed
        <button
          type="button"
          aria-label="Undo removal"
          onClick={() => {
            show(null);
            cancel();
            step();
          }}
        >
          <IconUndo size={14} />
          Undo
        </button>
      </div>
    ) : null;

  return { message, remove };
}

type HistoryControls = ReturnType<typeof useHistory>;

type Editing = ReturnType<typeof useEditing>;

function shapeInBox(
  shape: "line" | "rectangle" | "circle" | "custom",
  box: [number, number, number, number],
  size: { width: number; height: number },
): Partial<Placement> {
  const [bx, by, bw, bh] = box;
  if (shape === "rectangle") {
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

function drawingCommands(
  { doc, update }: HistoryControls,
  editing: Editing,
  items: Placement[],
  sources: Source[] | undefined,
  canvasSize: { width: number; height: number },
  containFor: (src: Source) => boolean,
) {
  const { focus, cancel } = editing;
  const { scene, project } = doc;

  function add(k: Kind, src: Source, points?: Point2D[], shared?: Placement) {
    const id = crypto.randomUUID();
    const dest = prepareSource(src, items);
    const path = points ?? items.find((i) => sourceKey(i.target) === sourceKey(dest))?.points;

    const base = { ...place(k, scene, dest, id, id, sources), points: path };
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

  function pick(src: Source) {
    focus("", src);
  }

  function addShape(
    shape: "line" | "rectangle" | "circle" | "custom",
    kind: Kind = "lights",
    dest: Source = screen,
  ) {
    const id = crypto.randomUUID();
    const size = doc.layout?.size ?? canvasSize;
    const base =
      scene === blank
        ? widgetPlacement(place(kind, scene, screen, id, id, sources), kind, items)
        : place(kind, scene, prepareSource(dest, items), id, id, sources);
    const sourceContain =
      scene !== blank &&
      (containFor(dest) ||
        items.some((entry) => sourceKey(entry.target) === sourceKey(dest) && entry.contain));

    const autoName = nextDecorationName(kind, project.items, project.styles, scene, base.target);
    const next: Placement = {
      ...base,
      ...initialShapeGeometry(shape, size, scene === blank ? undefined : dest),
      contour: id,
      aspect: aspectOf(size),
      ...(autoName ? { name: autoName } : undefined),
      ...(sourceContain ? { contain: true } : undefined),
    };

    const nextStyle =
      shape === "rectangle" ? splitAtCornersIfLights(kind, next, size) : styleFor(kind);

    update({
      scene,
      id,
      project: {
        items: [...project.items, next],
        styles: { ...project.styles, [id]: nextStyle },
      },
    });

    cancel();
    if (shape === "custom") editing.select(selectContour(id));
  }

  return {
    add,
    addShape,
    pick,
    attach: (item: Placement, kind: Kind) => add(kind, item.target, undefined, item),
  };
}

function styleCommands({ doc, update }: HistoryControls, item: Placement | undefined) {
  const { project } = doc;

  function patch(p: Placement, delta: Partial<Placement>, record = true, nextStyle?: Style) {
    const items = changePlacement(project.items, p, delta);
    const styles = nextStyle ? { ...project.styles, [p.style]: nextStyle } : project.styles;
    update({ ...doc, project: { ...project, items, styles } }, record);
  }

  function change(style: Style, record = true) {
    if (item)
      update(
        { ...doc, project: { ...project, styles: { ...project.styles, [item.style]: style } } },
        record,
      );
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

  function duplicate(source: Placement) {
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
  }

  function duplicateGroup(group: Placement[]) {
    if (!group.length) return;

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

      const copy = clonePlacement(
        source,
        style.kind,
        [...project.items, ...copies],
        styles,
        contour,
      );
      styles[copy.id] = structuredClone(style);
      copies.push(copy);
    }

    if (!copies.length) return;

    const firstSelectable = copies.find((entry) => !isEmptyShape(entry));

    update({
      ...doc,
      id: firstSelectable?.id ?? doc.id,
      project: { items: [...project.items, ...copies], styles },
    });
  }

  function removeGroup(group: Placement[]) {
    if (!group.length) return;

    const removed = new Set(group.map((entry) => entry.id));
    const remaining = project.items.filter((entry) => !removed.has(entry.id));
    const usedStyles = new Set(remaining.map((entry) => entry.style));
    const styles = Object.fromEntries(
      Object.entries(project.styles).filter(([key]) => usedStyles.has(key)),
    );
    const nextId = removed.has(doc.id)
      ? (remaining.find((entry) => entry.scene === doc.scene && !isEmptyShape(entry))?.id ?? "")
      : doc.id;

    update({ ...doc, id: nextId, project: { items: remaining, styles } });
  }

  function patchGroup(group: Placement[], delta: Partial<Placement>) {
    if (!group.length) return;

    const ids = new Set(group.map((entry) => entry.id));
    const items = project.items.map((entry) =>
      ids.has(entry.id) ? { ...entry, ...delta } : entry,
    );
    update({ ...doc, project: { ...project, items } });
  }

  return { patch, patchGroup, change, duplicate, duplicateGroup, removeGroup };
}

function resizeCircles(doc: DocumentState, next: WidgetLayout): Project {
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

export function useStudio(session: Session, history: WorkspaceHistory) {
  const raw = useHistory(session.screen, history);
  const size = raw.doc.layout?.size ?? session.video;
  const projectWithZones = useMemo(
    () => upgradeZones(raw.doc.project, size ?? { width: 1280, height: 720 }),
    [raw.doc.project, size],
  );
  const update: typeof raw.update = (next, record) => {
    const activeLayout = next.layout ?? raw.doc.layout;
    const activeSize = activeLayout?.size ?? size ?? { width: 1280, height: 720 };
    const project =
      activeLayout && !activeLayout.auto && activeLayout.contain
        ? containProject(next.project, activeLayout.size)
        : !activeLayout
          ? containProjectItems(next.project, activeSize)
          : next.project;
    raw.update(project === next.project ? next : { ...next, project }, record);
  };

  const controls = { ...raw, update, doc: { ...raw.doc, project: projectWithZones } };
  const widgetIssue = useWidgetSave(
    session.screen === "manual" ? session.widgets.current : undefined,
  );

  const { doc, step, canUndo, canRedo, undoTitle, issue } = controls;
  const { scene, project, id, layout } = doc;

  const { scenes } = useScenes();

  const items = useMemo(
    () =>
      project.items.filter((i) => i.scene === scene).map((entry) => onLine(entry, layout?.size)),
    [project, scene, layout],
  );

  const item = items.find((i) => i.id === id);
  const style = item && project.styles[item.style];
  const editing = useEditing(controls, history, item, style);
  const { cancel, target } = editing;

  const styles = project.styles;

  const deletion = useDeletion(doc, update, cancel, step, target);

  const [sourceContainPrefs, setSourceContainPrefs] = useState<Record<string, boolean>>({});
  const containFor = (src: Source) => {
    const key = sourceKey(src);
    const owned = items.filter((entry) => sourceKey(entry.target) === key);
    if (owned.length > 0) return owned.every((entry) => entry.contain);
    return Boolean(sourceContainPrefs[`${scene}:${key}`]);
  };

  const setSourceContain = (src: Source, next: boolean) => {
    const key = sourceKey(src);
    setSourceContainPrefs((prev) => ({ ...prev, [`${scene}:${key}`]: next }));
    const owned = project.items.some(
      (entry) => entry.scene === scene && sourceKey(entry.target) === key,
    );
    if (!owned) return;

    const nextItems = project.items.map((entry) =>
      entry.scene === scene && sourceKey(entry.target) === key
        ? { ...entry, contain: next || undefined }
        : entry,
    );
    update({ ...doc, project: { ...project, items: nextItems } });
  };

  return {
    ...editing,
    ...doc,
    containFor,
    setSourceContain,
    discardPreview: raw.discardPreview,
    canvasSize: size ?? { width: 1280, height: 720 },
    line: lineEdge(layout?.size),
    editPath(points: Point2D[], closed?: boolean, record = true) {
      const next = editPath(doc, item, points, closed);
      if (next === doc) return;

      if (
        points.length !== item?.points?.length ||
        (closed !== undefined && closed !== item?.closed)
      )
        editing.select(
          editing.selection?.edit === "contour" && item ? selectContour(item.id) : null,
        );

      update(next, record);
    },
    configure(next: WidgetLayout) {
      const sameFrame =
        next.auto === doc.layout?.auto &&
        next.shape === doc.layout?.shape &&
        next.size.width === doc.layout?.size.width &&
        next.size.height === doc.layout?.size.height;
      if (!sameFrame) cancel();
      update({ ...doc, layout: next, project: resizeCircles(doc, next) });
    },
    edited: controls.edited,
    ...deletion,
    ...drawingCommands(
      controls,
      editing,
      items,
      scenes[scene]?.sources,
      size ?? { width: 1280, height: 720 },
      containFor,
    ),
    ...styleCommands(controls, item),
    ...placementActions(doc, style, update, cancel),
    canUndo,
    canRedo,
    undoTitle,
    issue: issue || widgetIssue,
    items,
    item,
    style,
    styles,
    update,
  };
}

export type Studio = ReturnType<typeof useStudio>;
