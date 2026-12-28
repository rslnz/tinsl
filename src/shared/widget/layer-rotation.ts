import type { Video } from "../geometry/obs-geometry.js";
import { orientedFrame } from "../geometry/oriented-frame.js";
import { normalizedRotation } from "../geometry/transform-path.js";
import { H, type Placement, W } from "../scene/scene.js";
import type { Point2D } from "./schema.js";

export function rotationPivot(
  shape: Pick<Placement, "rotation" | "points" | "curves" | "closed">,
  size: Video,
): { angle: number; center: Point2D } {
  if (!shape.points?.length) return { angle: 0, center: [0, 0] };
  const frame = orientedFrame(shape, size);
  const [x, y] = frame.at([0.5, 0.5]);
  return { angle: normalizedRotation(frame.degrees), center: [x / W, y / H] };
}
