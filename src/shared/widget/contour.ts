import { ellipse } from "../geometry/bezier.js";
import { circleBox } from "../geometry/decoration-shape.js";
import type { Video } from "../geometry/obs-geometry.js";
import { initialPath } from "../geometry/path-edit.js";
import { H, type Placement, screen, W } from "../scene/scene.js";
import type { Point2D } from "./schema.js";

export type Preset = "line" | "rectangle" | "circle";

export function aspectOf(size: Video) {
  return (size.width * H) / (size.height * W);
}

export function preset(kind: Preset, size: Video): Partial<Placement> {
  if (kind === "line")
    return { points: initialPath(), closed: false, rounding: 0, joinAnchor: undefined };
  if (kind === "circle") return ellipse(circleBox(size));
  const [x, y, w, h] = screen.box;

  return {
    points: [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ],
    closed: true,
    rounding: 0,
    joinAnchor: undefined,
  };
}

export function rotateContour(
  points: Point2D[],
  size: Video,
  degrees: number,
  factor = 1,
): Point2D[] {
  const rad = (degrees * Math.PI) / 180,
    cos = Math.cos(rad),
    sin = Math.sin(rad);
  const aspect = aspectOf(size);
  const xs = points.map(([x]) => x),
    ys = points.map(([, y]) => y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2,
    cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const rotated: Point2D[] = points.map(([x, y]) => [
    (x - cx) * cos - ((y - cy) * sin) / aspect,
    (x - cx) * sin * aspect + (y - cy) * cos,
  ]);

  return rotated.map(([dx, dy]) => [cx + dx * factor, cy + dy * factor]);
}
