import type { Point2D } from "../widget/schema.js";

function clearance(points: Point2D[], x: number, y: number): number {
  let inside = false;
  let nearest = Infinity;
  let [a, b] = points.at(-1) ?? [0, 0];
  for (const [u, v] of points) {
    const dx = u - a;
    const dy = v - b;
    if (b > y !== v > y && x < a + (dx * (y - b)) / dy) inside = !inside;
    const t = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1)));
    nearest = Math.min(nearest, (x - a - t * dx) ** 2 + (y - b - t * dy) ** 2);
    a = u;
    b = v;
  }

  return (inside ? 1 : -1) * Math.sqrt(nearest);
}

// Estimate the largest inscribed radius on the full contour, independent of raster clipping.
export function featherWidth(points: Point2D[], percent: number): number {
  if (!percent || points.length < 3) return 0;
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const [x, y] of points) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }

  const w = (right - left) / 2;
  const h = (bottom - top) / 2;
  const limit = Math.min(w, h);
  let best = 0;

  // Distance to the boundary can increase by at most the cell's half diagonal.
  // Keep the upper bound so even an off-grid peak is covered at 100%.
  function bound(x: number, y: number, dx: number, dy: number, depth: number): number {
    const d = clearance(points, x, y);
    best = Math.max(best, d);
    const upper = Math.min(limit, d + Math.hypot(dx, dy));
    if (upper <= best + 0.5 || depth === 0) return upper;

    const a = dx / 2;
    const b = dy / 2;
    return Math.max(
      bound(x - a, y - b, a, b, depth - 1),
      bound(x + a, y - b, a, b, depth - 1),
      bound(x - a, y + b, a, b, depth - 1),
      bound(x + a, y + b, a, b, depth - 1),
    );
  }

  return (bound(left + w, top + h, w, h, 9) * percent) / 100;
}

// Translation and softness changes preserve the inscribed radius. Keep the
// previous contour only for the lifetime of the editor or renderer using it.
export function createFeatherMeasure() {
  let previous: Point2D[] = [];
  let radius = 0;

  return (points: Point2D[], percent: number) => {
    const origin = points[0];
    const last = previous[0];
    if (!origin || !percent) return 0;
    const same =
      last &&
      points.length === previous.length &&
      points.every(([x, y], i) => {
        const p = previous[i];
        return (
          p &&
          Math.abs(x - origin[0] - p[0] + last[0]) < 1e-6 &&
          Math.abs(y - origin[1] - p[1] + last[1]) < 1e-6
        );
      });
    if (!same) {
      radius = featherWidth(points, 100);
      previous = points;
    }

    return (radius * percent) / 100;
  };
}
