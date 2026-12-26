import type { Video } from "../geometry/obs-geometry.js";
import { insidePolygon } from "../geometry/picking.js";
import { closedPath, type Placement, pathOf, type Style } from "../scene/scene.js";
import type { Point2D } from "../widget/schema.js";
import { intervals } from "./dividers.js";
import { pieces, ruler } from "./zones.js";

export interface OverflowZones {
  down: number[];
  up: number[];
  sag: number[];
  count: number;
}

function outsideBothSides(x: number, y: number, eps: number, poly: Point2D[]) {
  return !insidePolygon([x - eps, y], poly) && !insidePolygon([x + eps, y], poly);
}

function edgeOverflow(a: Point2D, b: Point2D, poly: Point2D[], eps: number) {
  const dx = b[0] - a[0];
  const len = Math.hypot(dx, b[1] - a[1]);
  if (len < 1e-4) return { down: false, up: false, sag: false };

  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;

  if (Math.abs(dx) / len > 0.05) {
    const down = !insidePolygon([mx, my + eps], poly);
    const up = !insidePolygon([mx, my - eps], poly);

    return { down, up, sag: down };
  }

  return {
    down: outsideBothSides(mx, Math.max(a[1], b[1]) + eps, eps, poly),
    up: outsideBothSides(mx, Math.min(a[1], b[1]) - eps, eps, poly),
    sag: false,
  };
}

function zoneOverflow(pts: Point2D[], poly: Point2D[], eps: number) {
  let down = false;
  let up = false;
  let sag = false;

  for (let k = 0; k + 1 < pts.length; k++) {
    const a = pts[k];
    const b = pts[k + 1];
    if (!a || !b) continue;

    const hit = edgeOverflow(a, b, poly, eps);
    if (hit.down) down = true;
    if (hit.up) up = true;
    if (hit.sag) sag = true;
  }

  return { down, up, sag };
}

export function overflowZonesOf(
  item: Placement,
  style: Style,
  size: Video,
): OverflowZones | undefined {
  const closed = closedPath(item);
  const dividers = style.dividers;
  if (!closed || !dividers?.cuts.length) return;

  const path = pathOf(item);
  const metric = ruler(path, closed, size);
  if (!metric.total) return;

  const rows = intervals(dividers);
  if (rows.length < 2) return;

  const ys = path.map(([, y]) => y);
  const span = Math.max(...ys) - Math.min(...ys);
  if (span < 1) return;

  const eps = Math.max(0.5, span * 0.005);
  const down: number[] = [];
  const up: number[] = [];
  const sag: number[] = [];

  for (const [i, range] of rows.entries()) {
    const pts = pieces(range, 1, closed).flatMap(([a, b]) =>
      metric.slice([a * metric.total, b * metric.total]),
    );
    if (pts.length < 2) continue;

    const hit = zoneOverflow(pts, path, eps);
    if (hit.down) down.push(i);
    if (hit.up) up.push(i);
    if (hit.sag) sag.push(i);
  }

  return { down, up, sag, count: rows.length };
}
