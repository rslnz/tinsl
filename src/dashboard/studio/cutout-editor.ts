import { createCutout, cutoutFrame, cutoutName } from "../../shared/geometry/cutouts.js";
import {
  closedPath,
  decorationName,
  type Placement,
  pathOf,
  screen,
  sourceOutline,
} from "../../shared/scene/scene.js";
import { aspectOf } from "../../shared/widget/contour.js";
import { type Cutout, MAX_CUTOUTS } from "../../shared/widget/cutouts.js";
import type { Point2D } from "../../shared/widget/schema.js";
import { selectContour } from "../frame-selection.js";
import type { CutoutListProps } from "../inspectors/cutout-list.js";
import { editPath } from "./canvas/path-history.js";
import type { Studio } from "./use-studio.js";

export interface CutoutFocus {
  owner: string;
  id: string;
  editing: boolean;
  vertices?: number[];
  draft?: Point2D[];
}

function shapeChoices(studio: Studio, parent: Placement) {
  const seen = new Set([parent.contour ?? parent.id]);
  return studio.items.flatMap((item) => {
    const key = item.contour ?? item.id;
    if (seen.has(key) || !closedPath(item)) return [];
    seen.add(key);
    const label = decorationName(item, studio.project);
    const { curves, corners, rounding, rotation, lockRatio } = item;
    return [
      {
        key,
        label,
        shape: {
          points: item.points ?? pathOf(item),
          curves,
          corners,
          rounding,
          rotation,
          lockRatio,
        },
      },
    ];
  });
}

function cutoutTransfers(
  studio: Studio,
  parent: Placement,
  insert: (cut: Cutout) => void,
): Pick<CutoutListProps, "copy" | "clipboard" | "shapes" | "sources" | "importShape"> {
  return {
    copy: (cut) => {
      studio.copyCutout(cutoutFrame(parent, studio.canvasSize).toWorld(cut));
      studio.notify("Cutout copied");
    },
    clipboard: studio.cutoutClipboard,
    shapes: () => shapeChoices(studio, parent),
    sources: () =>
      studio.sceneSources
        .filter((src) => src.box[2] > 0 && src.box[3] > 0)
        .map((src) => ({ key: src.id, label: src.name, shape: { points: sourceOutline(src) } })),
    importShape: (shape, name) => {
      const world = {
        ...structuredClone(shape),
        softness: shape.softness ?? 20,
        name: cutoutName(parent.cutouts ?? [], name),
        id: crypto.randomUUID(),
        hidden: false,
      };
      insert(cutoutFrame(parent, studio.canvasSize).toLocal(world));
    },
  };
}

export function cutoutList(studio: Studio, parent: Placement): CutoutListProps {
  const items = parent.cutouts ?? [];
  const change = (cutouts: Cutout[]) => studio.patch(parent, { cutouts });
  const focus = (id: string, editing: boolean) =>
    studio.showCutout({ id, owner: parent.id, editing });
  function insert(cut: Cutout) {
    if (items.length >= MAX_CUTOUTS) return;
    change([...items, cut]);
    focus(cut.id, true);
  }

  return {
    owner: parent.id,
    setOwner: studio.setCutoutOwner,
    hovered: studio.cutout?.id,
    ...cutoutTransfers(studio, parent, insert),
    items,
    change,
    edit: (id) => focus(id, true),
    show: (id) => {
      if (id) focus(id, false);
      else studio.showCutout((current) => (current?.editing ? current : null));
    },
    add: (kind) => {
      if (items.length >= MAX_CUTOUTS) return;
      if (kind === "custom") {
        studio.showCutout({ owner: parent.id, id: "", editing: true, draft: [] });
        return;
      }

      insert(createCutout(parent, studio.canvasSize, kind));
    },
  };
}

export function canCloseCutout(points: Point2D[]): boolean {
  const a = points[0],
    b = points[1];
  if (!a || !b) return false;
  return points.some(
    ([x, y]) => Math.abs((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) > 1e-6,
  );
}

export function completeCutout(studio: Studio) {
  const parent = studio.item,
    draft = studio.cutout?.draft;
  if (!parent || !draft || !canCloseCutout(draft)) return;
  const list = cutoutList(studio, parent);
  if (list.items.length >= MAX_CUTOUTS) return;
  const cut = createCutout(parent, studio.canvasSize, "custom", draft);
  list.change([...list.items, cut]);
  list.edit(cut.id);
}

export function cutoutShape(studio: Studio, parent: Placement, world: Cutout): Placement {
  return {
    ...parent,
    ...world,
    id: parent.id,
    contour: undefined,
    cutouts: undefined,
    closed: true,
    pointShape: undefined,
    contain: false,
    rotationBase: world.rotationBase,
    rounding: world.rounding,
    corners: world.corners,
    lockRatio: world.lockRatio,
    target: screen,
    aspect: aspectOf(studio.canvasSize),
  };
}

export function cutoutEditor(studio: Studio) {
  const parent = studio.item,
    focus = studio.cutout;
  const cut = parent?.cutouts?.find((c) => c.id === focus?.id);
  if (!cut || !parent || !focus) return;
  const frame = cutoutFrame(parent, studio.canvasSize);
  const world = frame.toWorld(cut);
  const shape = cutoutShape(studio, parent, world);

  const save = (value: Cutout, record = true) => {
    const cutouts = parent.cutouts?.map((c) => (c.id === cut.id ? value : c));
    studio.patch(parent, { cutouts }, record);
  };

  const convert = (delta: Partial<Placement>) => {
    const { points, rotation, rounding, curves, corners, lockRatio } = { ...shape, ...delta };
    if (!points || points.length < 3) return cut;
    const rotationBase =
      "points" in delta || "curves" in delta ? delta.rotationBase : shape.rotationBase;
    return frame.toLocal({
      ...cut,
      points,
      rotation,
      rotationBase,
      rounding,
      curves,
      corners,
      lockRatio,
    });
  };

  const editor = editingStudio(studio, focus, shape, (delta, record) =>
    save(convert(delta), record),
  );
  return { editor, shape, cut, save, convert, world };
}

function editingStudio(
  studio: Studio,
  focus: CutoutFocus,
  shape: Placement,
  patch: (delta: Partial<Placement>, record?: boolean) => void,
): Studio {
  const vertices = focus.vertices?.filter((i) => i < (shape.points?.length ?? 0));
  const editor: Studio = {
    ...studio,
    item: shape,
    layout: undefined,
    selection: vertices ? selectContour(shape.id, vertices) : null,
    cancel: () => studio.showCutout({ ...focus, vertices: undefined }),
    select: (next) =>
      studio.showCutout({
        ...focus,
        vertices: next?.edit === "contour" && next.points !== false ? next.vertices : undefined,
      }),
    patch: (_, delta, record) => patch(delta, record),
    editPath: (points, _closed, record) => {
      if (points.length < 3) return;
      const project = { items: [shape], styles: studio.styles };
      const result = editPath({ project, id: shape.id, scene: shape.scene }, shape, points, true);
      const modified = result.project.items[0];
      if (modified) patch(modified, record);
    },
  };
  return editor;
}
