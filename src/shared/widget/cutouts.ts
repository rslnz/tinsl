import type { Curves } from "../geometry/bezier.js";
import type { Corners } from "../geometry/corners.js";
import type { RotationBase } from "../geometry/transform-path.js";
import { inRange, isRecord, isTuple } from "./guards.js";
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

export interface CutoutMask {
  points: Point2D[];
  softness: number;
}

function isMask(value: unknown): value is CutoutMask {
  return (
    isRecord(value) &&
    inRange(value.softness, 0, 100) &&
    Array.isArray(value.points) &&
    value.points.length >= 3 &&
    value.points.every((p) => isTuple(p, 2))
  );
}

export function validMasks(value: unknown): boolean {
  return (
    value === undefined ||
    (Array.isArray(value) && value.length <= MAX_CUTOUTS && value.every(isMask))
  );
}
