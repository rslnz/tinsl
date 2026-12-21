import type { Curves } from "../geometry/bezier.js";
import type { Corners } from "../geometry/corners.js";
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
  rotationBase?: import("../geometry/transform-path.js").RotationBase;
  lockRatio?: boolean;
  softness: number;
}

export interface CutoutMask {
  points: Point2D[];
  softness: number;
}

function isMask(value: unknown): value is CutoutMask {
  if (!value || typeof value !== "object") return false;
  const mask = value as Record<string, unknown>;
  return (
    typeof mask.softness === "number" &&
    mask.softness >= 0 &&
    mask.softness <= 100 &&
    Array.isArray(mask.points) &&
    mask.points.length >= 3 &&
    mask.points.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))
  );
}

export function validMasks(value: unknown): boolean {
  return (
    value === undefined ||
    (Array.isArray(value) && value.length <= MAX_CUTOUTS && value.every(isMask))
  );
}
