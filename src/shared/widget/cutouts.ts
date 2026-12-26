import * as v from "valibot";
import type { Curves } from "../geometry/bezier.js";
import type { Corners } from "../geometry/corners.js";
import type { RotationBase } from "../geometry/transform-path.js";
import { bounded, isRecord, isTuple } from "./guards.js";
import type { Point2D } from "./schema.js";

export const MAX_CUTOUTS = 16;

export interface Cutout {
  id: string;
  name: string;
  hidden?: boolean;
  points: Point2D[];
  curves?: Curves;
  corners?: Corners;
  rounding?: number;
  rotation?: number;
  rotationBase?: RotationBase;
  lockRatio?: boolean;
  softness: number;
}

const mask = v.object({
  points: v.custom<Point2D[]>(
    (value) =>
      Array.isArray(value) && value.length >= 3 && value.every((point) => isTuple(point, 2)),
  ),
  softness: bounded(0, 100),
});

export type CutoutMask = v.InferOutput<typeof mask>;

export const masks = v.optional(
  v.custom<CutoutMask[]>(
    (value) =>
      Array.isArray(value) &&
      value.length <= MAX_CUTOUTS &&
      value.every((item) => isRecord(item) && v.is(mask, item)),
  ),
);

export function validMasks(value: unknown): boolean {
  return v.is(masks, value);
}
