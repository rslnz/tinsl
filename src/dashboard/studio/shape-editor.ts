import { contourLimits } from "../../shared/geometry/contain.js";
import type { Video } from "../../shared/geometry/obs-geometry.js";
import {
  bounds,
  closedPath,
  custom,
  type Placement,
  requiresClosedShape,
  type Style,
} from "../../shared/scene/scene.js";
import { isPlacementContained } from "../../shared/widget/layout.js";
import type { Point2D } from "../../shared/widget/schema.js";
import { selectContour } from "../frame-selection.js";
import type { PartHover } from "./use-editing.js";
import type { Studio } from "./use-studio.js";

export interface PlacementEditor {
  canvasSize: Video;
  patch: (item: Placement, delta: Partial<Placement>, record?: boolean, style?: Style) => void;
  editPath: (points: Point2D[], closed?: boolean, record?: boolean) => void;
}

export interface ShapeEditor extends PartHover {
  item: Placement | undefined;
  canvasSize: Video;
  minimumPoints: 2 | 3;
  vertices?: number[];
  limits?: () => ReturnType<typeof contourLimits>;
  previewRotation?: number;
  setPreviewRotation: (degrees: number | undefined) => void;
  selectVertices: (vertices?: number[]) => void;
  patch: (delta: Partial<Placement>, record?: boolean) => void;
  setPoints: (points: Point2D[], record?: boolean) => void;
  removeVertices: (indices: number[]) => void;
}

export function shapeControls(
  studio: Pick<
    Studio,
    | "canvasSize"
    | "partEvents"
    | "hoveredPart"
    | "setHoveredPart"
    | "previewRotation"
    | "setPreviewRotation"
  >,
) {
  const {
    canvasSize,
    partEvents,
    hoveredPart,
    setHoveredPart,
    previewRotation,
    setPreviewRotation,
  } = studio;
  return {
    canvasSize,
    partEvents,
    hoveredPart,
    setHoveredPart,
    previewRotation,
    setPreviewRotation,
  };
}

export function shapeEditor(studio: Studio): ShapeEditor {
  const { item, selection, project, canvasSize, layout } = studio;
  return {
    ...shapeControls(studio),
    item,
    minimumPoints: item && requiresClosedShape(item, project) ? 3 : 2,
    vertices: selection?.edit === "contour" ? selection.vertices : undefined,
    limits:
      item && isPlacementContained(layout, item)
        ? () => contourLimits(item, project, canvasSize, layout ? undefined : item.target.box)
        : undefined,
    selectVertices(vertices) {
      studio.select(item && vertices ? selectContour(item.id, vertices) : null);
    },
    patch(delta, record) {
      if (!item) return;
      if (!layout && custom(item.target) && delta.points && !delta.target)
        delta = { ...delta, target: { ...item.target, box: bounds(delta.points) } };
      if (!item.points && delta.points && !("closed" in delta))
        delta = { ...delta, closed: closedPath(item) };
      studio.patch(item, delta, record);
    },
    setPoints: (points, record) => studio.editPath(points, undefined, record),
    removeVertices(indices) {
      if (item?.points) studio.editPath(item.points.filter((_, i) => !indices.includes(i)));
    },
  };
}

export function dragLimits(editor: ShapeEditor) {
  const limits = editor.limits?.();
  return { contain: !!limits, limits, fitsInitial: Boolean(limits?.fits({})) };
}
