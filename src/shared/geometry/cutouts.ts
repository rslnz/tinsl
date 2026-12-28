import { aspectOf, H, outline, type Placement, W } from "../scene/scene.js";
import type { Cutout, CutoutMask } from "../widget/cutouts.js";
import { rotationPivot } from "../widget/layer-rotation.js";
import type { Point2D } from "../widget/schema.js";
import { ellipse, mapHandles, refreshSmoothCurves, remapCurves } from "./bezier.js";
import { roundedPath } from "./contour.js";
import { remapCorners } from "./corners.js";
import type { Video } from "./obs-geometry.js";
import { orientedFrame } from "./oriented-frame.js";
import { normalizedRotation } from "./transform-path.js";

type Convert = (p: Point2D) => Point2D;

// Store the contour in the parent's unrotated coordinate system. Handles
// are vectors, so translation only applies to vertices.
function mapShape(shape: Cutout, convert: Convert, angle: number): Cutout {
  const [x, y] = convert([0, 0]);
  const vector = (p: Point2D): Point2D => {
    const [a, b] = convert(p);
    return [a - x, b - y];
  };

  const base = shape.rotationBase;
  return {
    ...shape,
    rotationBase: base && {
      points: base.points.map(convert),
      curves: mapHandles(base.curves, vector),
      angle: normalizedRotation(base.angle + angle),
    },
    points: shape.points.map(convert),
    curves: mapHandles(shape.curves, vector),
    rotation: normalizedRotation((shape.rotation ?? 0) + angle),
  };
}

export function cutoutFrame(parent: Placement, size: Video) {
  const shape =
    (parent.points?.length ?? 0) >= 3
      ? parent
      : {
          ...parent,
          points: outline(parent),
          closed: true,
          curves: undefined,
          rotation: undefined,
        };
  const frame = orientedFrame(shape, size);
  const [x, y] = frame.local(frame.at([0, 0]));
  const world: Convert = ([u, v]) => frame.at([u / W, v / H]);
  const local: Convert = (p) => {
    const [a, b] = frame.local(p);
    return [
      ((a - x) * W) / Math.max(0.001, frame.width),
      ((b - y) * H) / Math.max(0.001, frame.height),
    ];
  };

  return {
    width: frame.width,
    height: frame.height,
    local,
    toWorld: (value: Cutout) => mapShape(value, world, frame.degrees),
    toLocal: (value: Cutout) => mapShape(value, local, -frame.degrees),
  };
}

export function createCutout(
  parent: Placement,
  size: Video,
  kind: "rectangle" | "circle" | "custom",
  points?: Point2D[],
): Cutout {
  const frame = cutoutFrame(parent, size);
  const diameter = Math.min(frame.width, frame.height) * 0.45;
  const w = (diameter / Math.max(1, frame.width)) * W,
    h = (diameter / Math.max(1, frame.height)) * H;
  const circle = kind === "circle" ? ellipse([(W - w) / 2, (H - h) / 2, w, h]) : undefined;
  const list = parent.cutouts ?? [];
  let i = list.length + 1;
  while (list.some((item) => item.name === `Cutout ${i}`)) i++;
  const rectangle: Point2D[] = [
    [0.3 * W, 0.3 * H],
    [0.7 * W, 0.3 * H],
    [0.7 * W, 0.7 * H],
    [0.3 * W, 0.7 * H],
  ];
  return {
    id: crypto.randomUUID(),
    name: `Cutout ${i}`,
    softness: 20,
    lockRatio: !!circle,
    points: points?.map(frame.local) ?? circle?.points ?? rectangle,
    curves: circle?.curves,
  };
}

export function cutoutMasks(item: Placement, size: Video): CutoutMask[] {
  const frame = cutoutFrame(item, size);
  if (frame.width < 0.001 || frame.height < 0.001) return [];

  const aspect = aspectOf(size);
  return (item.cutouts ?? [])
    .filter((c) => !c.hidden)
    .map((value) => {
      const cut = frame.toWorld(value);
      const points = roundedPath(
        cut.points,
        true,
        cut.rounding ?? 0,
        aspect,
        cut.corners,
        cut.curves,
      );
      const mask: CutoutMask = {
        points: points.map(([x, y]): Point2D => [x / W, y / H]),
        softness: cut.softness,
      };
      if (!item.pixelCanvas && value.rotation) {
        mask.pivot = rotationPivot({ ...cut, closed: true }, size);
      }

      return mask;
    })
    .filter((mask) => mask.points.length >= 3);
}

// Vertex edits change the parent's bounding box without moving its contents.
export function rebaseCutouts(before: Placement, after: Placement, size: Video): Placement {
  if (!before.cutouts?.length) return after;
  const from = cutoutFrame(before, size);
  const to = cutoutFrame(after, size);
  if (from.width < 0.001 || from.height < 0.001 || to.width < 0.001 || to.height < 0.001)
    return after;
  return { ...after, cutouts: before.cutouts.map((c) => to.toLocal(from.toWorld(c))) };
}

export function removeCutoutVertices(cut: Cutout, selected: number[]) {
  const indices = [...new Set(selected)]
    .filter((i) => i >= 0 && i < cut.points.length)
    .sort((a, b) => b - a);
  if (!indices.length || cut.points.length - indices.length < 3) return;
  let { points, curves, corners } = cut;

  // Both remappers operate on one topology change at a time.
  for (const index of indices) {
    const next = points.filter((_, i) => i !== index);
    curves = remapCurves(curves, points, next, true, false);
    corners = remapCorners(corners, points, next);
    points = next;
  }

  return {
    cut: {
      ...cut,
      points,
      curves: refreshSmoothCurves(curves, points, true),
      corners,
      rotationBase: undefined,
    },
    index: Math.min(indices.at(-1) ?? 0, points.length - 1),
  };
}

export function cutoutName(items: Cutout[], name: string) {
  const base = name.slice(0, 48).trimEnd();
  if (!items.some((item) => item.name === base)) return base;
  const stem = base.slice(0, 40).trimEnd();
  let next = `${stem} copy`;
  for (let i = 2; items.some((item) => item.name === next); i++) next = `${stem} copy ${i}`;
  return next;
}
