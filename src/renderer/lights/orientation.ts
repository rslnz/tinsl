import type { BulbOrientation, Point2D } from "../../shared/index.js";
import { noise } from "../math.js";

const HALF_TURN = Math.PI;

export function contourWinding(points: readonly Point2D[]): number {
  const first = points[0];
  const last = points.at(-1);

  if (
    !first ||
    !last ||
    points.length < 4 ||
    Math.hypot(first[0] - last[0], first[1] - last[1]) > 0.001
  )
    return 0;

  let area = 0;

  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1];
    const b = points[index];

    if (a && b) area += a[0] * b[1] - b[0] * a[1];
  }

  return Math.sign(area);
}

export function bulbOrientationAngle(
  orientation: BulbOrientation,
  tangent: Point2D,
  winding: number,
  index: number,
  seed: number,
): number {
  const [dx, dy] = tangent;
  const inward = Math.atan2(dy, dx) + (winding < 0 ? HALF_TURN : 0);

  switch (orientation) {
    case "up":
      return HALF_TURN;
    case "left":
      return HALF_TURN / 2;
    case "right":
      return -HALF_TURN / 2;
    case "inward":
      return winding ? inward : 0;
    case "outward":
      return winding ? inward + HALF_TURN : 0;
    case "alternating":
      return Math.atan2(dy, dx) + (index % 2) * HALF_TURN;
    case "mixed":
      return noise(index * 23 + 13, seed) * 2 * HALF_TURN;
    default:
      return 0;
  }
}
