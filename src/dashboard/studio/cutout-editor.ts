import { createCutout, cutoutFrame } from "../../shared/geometry/cutouts.js";
import { type Placement, screen } from "../../shared/scene/scene.js";
import { aspectOf } from "../../shared/widget/contour.js";
import type { Point2D } from "../../shared/widget/schema.js";
import { MAX_TEXTURE_CUTOUTS, type TextureCutout } from "../../shared/widget/textures.js";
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

export function cutoutList(studio: Studio, parent: Placement): CutoutListProps {
  const items = parent.cutouts ?? [];
  const change = (cutouts: TextureCutout[]) => studio.patch(parent, { cutouts });
  const focus = (id: string, editing: boolean) =>
    studio.showCutout({ id, owner: parent.id, editing });
  return {
    items,
    change,
    edit: (id) => focus(id, true),
    show: (id) => {
      if (id) focus(id, false);
      else studio.showCutout((current) => (current?.editing ? current : null));
    },
    add: (kind) => {
      if (items.length >= MAX_TEXTURE_CUTOUTS) return;
      if (kind === "custom") {
        studio.showCutout({ owner: parent.id, id: "", editing: true, draft: [] });
        return;
      }

      const cut = createCutout(parent, studio.canvasSize, kind);
      change([...items, cut]);
      focus(cut.id, true);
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
  if (list.items.length >= MAX_TEXTURE_CUTOUTS) return;
  const cut = createCutout(parent, studio.canvasSize, "custom", draft);
  list.change([...list.items, cut]);
  list.edit(cut.id);
}

function cutoutShape(studio: Studio, parent: Placement, world: TextureCutout): Placement {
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

  const save = (value: TextureCutout, record = true) => {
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
