import {
  createCutout,
  cutoutFrame,
  cutoutName,
  removeCutoutVertices,
} from "../../shared/geometry/cutouts.js";
import {
  aspectOf,
  closedPath,
  decorationName,
  type Placement,
  pathOf,
  screen,
  sourceOutline,
} from "../../shared/scene/scene.js";
import { type Cutout, MAX_CUTOUTS } from "../../shared/widget/cutouts.js";
import type { Point2D } from "../../shared/widget/schema.js";
import type { CutoutListProps } from "../inspectors/cutout-list.js";
import { remapContour } from "./canvas/path-history.js";
import { type ShapeEditor, shapeControls } from "./shape-editor.js";
import type { Studio } from "./use-studio.js";

export type CutoutControls = Pick<
  Studio,
  | "item"
  | "items"
  | "project"
  | "canvasSize"
  | "sceneSources"
  | "cutout"
  | "showCutout"
  | "cutoutClipboard"
  | "copyCutout"
  | "notify"
  | "selection"
  | "select"
  | "patch"
  | "partEvents"
  | "hoveredPart"
  | "setHoveredPart"
  | "previewRotation"
  | "setPreviewRotation"
>;

export interface CutoutFocus {
  owner: string;
  id: string;
  editing: boolean;
  vertices?: number[];
  draft?: Point2D[];
}

function shapeChoices(studio: Pick<CutoutControls, "items" | "project">, parent: Placement) {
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
  studio: CutoutControls,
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

export function cutoutList(
  studio: CutoutControls,
  parent: Placement,
): CutoutListProps & { hovered?: string; show: (id: string | null) => void } {
  const items = parent.cutouts ?? [];
  const change = (cutouts: Cutout[]) => {
    studio.patch(parent, { cutouts });
    studio.showCutout((current) =>
      current?.id && !cutouts.some((c) => c.id === current.id) ? null : current,
    );
  };

  const focus = (id: string, editing: boolean) => {
    if (editing && studio.selection) studio.select(null);
    studio.showCutout({ id, owner: parent.id, editing });
  };

  function insert(cut: Cutout) {
    if (items.length >= MAX_CUTOUTS) return;
    change([...items, cut]);
    focus(cut.id, true);
  }

  return {
    hovered: studio.cutout?.id,
    ...cutoutTransfers(studio, parent, insert),
    items,
    change,
    edit: (id) => focus(id, true),
    show: (id) => {
      studio.showCutout((current) => {
        if (current?.editing) return current;
        return id ? { id, owner: parent.id, editing: false } : null;
      });
    },
    add: (kind) => {
      if (items.length >= MAX_CUTOUTS) return;
      if (kind === "custom") {
        if (studio.selection) studio.select(null);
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

export function completeCutout(studio: CutoutControls) {
  const parent = studio.item,
    draft = studio.cutout?.draft;
  if (!parent || !draft || !canCloseCutout(draft)) return;
  const list = cutoutList(studio, parent);
  if (list.items.length >= MAX_CUTOUTS) return;
  const cut = createCutout(parent, studio.canvasSize, "custom", draft);
  list.change([...list.items, cut]);
  list.edit(cut.id);
}

export function cutoutShape(
  canvasSize: { width: number; height: number },
  parent: Placement,
  world: Cutout,
): Placement {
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
    aspect: aspectOf(canvasSize),
  };
}

export function applyCutoutDelta(
  frame: ReturnType<typeof cutoutFrame>,
  shape: Placement,
  cut: Cutout,
  delta: Partial<Placement>,
): Cutout | undefined {
  const { points, rotation, rounding, curves, corners, lockRatio } = { ...shape, ...delta };
  if (!points || points.length < 3) return;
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
}

export function cutoutEditor(studio: CutoutControls) {
  const parent = studio.item,
    focus = studio.cutout;
  const cut = parent?.cutouts?.find((c) => c.id === focus?.id);
  if (!cut || !parent || !focus) return;
  const frame = cutoutFrame(parent, studio.canvasSize);
  const world = frame.toWorld(cut);
  const shape = cutoutShape(studio.canvasSize, parent, world);

  const save = (value: Cutout, record = true) => {
    const cutouts = parent.cutouts?.map((c) => (c.id === cut.id ? value : c));
    studio.patch(parent, { cutouts }, record);
  };

  const convert = (delta: Partial<Placement>) => applyCutoutDelta(frame, shape, cut, delta) ?? cut;

  const selectVertices = (vertices?: number[]) => {
    studio.showCutout({ ...focus, vertices });
  };

  const editor: ShapeEditor = {
    ...shapeControls(studio),
    item: shape,
    minimumPoints: 3,
    vertices: focus.vertices?.filter((i) => i < world.points.length),
    selectVertices,
    patch: (delta, record) => save(convert(delta), record),
    setPoints(points, record) {
      if (points.length < 3) return;
      const remapped = remapContour(shape, world.points, points, true, true);
      save(convert({ points, ...remapped }), record);
    },
    removeVertices(indices) {
      const result = removeCutoutVertices(world, indices);
      if (!result) return;
      save(convert(result.cut));
      selectVertices([result.index]);
    },
  };
  return { editor, shape, cut, save };
}
