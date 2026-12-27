import type { Point2D } from "../widget/schema.js";

export function pointBounds(points: readonly Point2D[]) {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;

  for (const [x, y] of points) {
    if (x < left) left = x;
    if (y < top) top = y;
    if (x > right) right = x;
    if (y > bottom) bottom = y;
  }

  return { left, top, right, bottom };
}

export function changedVertexIndex(before: readonly Point2D[], after: readonly Point2D[]): number {
  const longer = before.length > after.length ? before : after;
  const shorter = longer === before ? after : before;
  return longer.findIndex(([x, y], i) => shorter[i]?.[0] !== x || shorter[i]?.[1] !== y);
}
