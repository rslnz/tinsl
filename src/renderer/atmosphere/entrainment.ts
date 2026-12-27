import { insidePolygon } from "../../shared/geometry/picking.js";
import { pointBounds } from "../../shared/geometry/points.js";
import type { AtmosphereLayer, Point2D } from "../../shared/widget/schema.js";
import type { AtmoParticle } from "../render-cache.js";

type Particle = Pick<AtmoParticle, "x" | "y" | "vx" | "vy"> & { lift?: number };
type Cells = Map<number, { particle: Particle; speed: number }[]>;

interface Groups {
  cells: Cells;
  stride: number;
  spacing: number;
  offsets: number[];
  radius: number;
}

function preparePolygon(points: Point2D[]) {
  const { top, bottom } = pointBounds(points);
  // Rounding near vertices can change which edges the ray crosses.
  return (pos: Point2D) => pos[1] >= top && pos[1] < bottom && insidePolygon(pos, points);
}

export function particleGroups(
  particles: Particle[],
  layer: AtmosphereLayer,
  width: number,
  height: number,
  radius: number,
): Groups {
  const cells: Cells = new Map();

  // Keep cell keys below 2^53 without changing the interaction radius.
  const spacing = Math.max(radius, Math.max(width, height) / 2 ** 26);
  const stride = Math.ceil(width / spacing) + 3;

  // The center cell alone can saturate the sum.
  const offsets = [0, -stride - 1, -stride, -stride + 1, -1, 1, stride - 1, stride, stride + 1];
  const groups = { cells, stride, spacing, offsets, radius };
  if (!particles.length) return groups;

  const inClip = layer.clipPath?.length ? preparePolygon(layer.clipPath) : undefined;
  const holes = layer.cutouts?.filter((c) => c.softness === 0).map((c) => preparePolygon(c.points));

  for (const p of particles) {
    if (p.x < 0 || p.y < 0 || p.x > width || p.y > height) continue;

    const pos: Point2D = [p.x / width, p.y / height];
    if (inClip && !inClip(pos)) continue;
    if (holes?.some((contains) => contains(pos))) continue;

    const key = Math.floor(p.x / spacing) + Math.floor(p.y / spacing) * stride;
    const cell = cells.get(key);
    const entry = { particle: p, speed: Math.hypot(p.vx, p.vy) };
    if (cell) cell.push(entry);
    else cells.set(key, [entry]);
  }

  return groups;
}

// Sum pairs, excluding each particle's own contribution. A single flake
// cannot light the air, and the glow fades continuously at the boundary.
export function groupStrength(groups: Groups, x: number, y: number, dx: number, dy: number) {
  const { cells, radius, stride, spacing, offsets } = groups;
  const origin = Math.floor(x / spacing) + Math.floor(y / spacing) * stride;

  let total = 0,
    pairs = 0;

  for (const offset of offsets) {
    const cell = cells.get(origin + offset);
    if (!cell) continue;

    for (const { particle: p, speed } of cell) {
      const rx = (p.x - x) / radius,
        ry = (p.y - y) / radius;
      const across = rx * dy - ry * dx;
      const d = rx * rx + ry * ry + 1.6 * across * across;
      if (d >= 1) continue;

      const along = (dx * p.vx + dy * p.vy) / Math.max(12, speed);
      const weight = (p.lift ?? 1) * Math.max(0, along) * (1 - d) ** 2;

      pairs += total * weight;
      total += weight;
      if (pairs >= 1) return 1;
    }
  }

  return pairs * (2 - pairs);
}
