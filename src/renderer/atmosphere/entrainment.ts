import { insidePolygon } from "../../shared/geometry/picking.js";
import type { AtmosphereLayer, Point2D } from "../../shared/widget/schema.js";
import type { AtmoParticle } from "../render-cache.js";

type Particle = Pick<AtmoParticle, "x" | "y" | "vx" | "vy"> & { lift?: number };
type Cells = Map<number, Particle[]>;
interface Groups {
  cells: Cells;
  stride: number;
  radius: number;
}

export function particleGroups(
  particles: Particle[],
  layer: AtmosphereLayer,
  width: number,
  height: number,
  radius: number,
): Groups {
  const cells: Cells = new Map();
  const stride = Math.ceil(width / radius) + 3;
  const holes = layer.cutouts?.filter((c) => c.softness === 0);
  for (const p of particles) {
    if (p.x < 0 || p.y < 0 || p.x > width || p.y > height) continue;
    const pos: Point2D = [p.x / width, p.y / height];
    if (layer.clipPath?.length && !insidePolygon(pos, layer.clipPath)) continue;
    if (holes?.some((c) => insidePolygon(pos, c.points))) continue;
    const key = Math.floor(p.x / radius) + Math.floor(p.y / radius) * stride;
    const cell = cells.get(key);
    if (cell) cell.push(p);
    else cells.set(key, [p]);
  }

  return { cells, stride, radius };
}

// Sum pairs, excluding each particle's own contribution. A single flake
// cannot light the air, and the glow fades continuously at the boundary.
export function groupStrength(
  { cells, stride, radius }: Groups,
  x: number,
  y: number,
  dx: number,
  dy: number,
) {
  const origin = Math.floor(x / radius) + Math.floor(y / radius) * stride;
  let total = 0,
    pairs = 0;
  for (let index = 0; index < 9; index++) {
    const cell = cells.get(origin + (Math.floor(index / 3) - 1) * stride + (index % 3) - 1);
    if (!cell) continue;
    for (const p of cell) {
      const rx = (p.x - x) / radius,
        ry = (p.y - y) / radius;
      const across = rx * dy - ry * dx;
      const d = rx * rx + ry * ry + 1.6 * across * across;
      if (d >= 1) continue;
      const along = (dx * p.vx + dy * p.vy) / Math.max(12, Math.hypot(p.vx, p.vy));
      const weight = (p.lift ?? 1) * Math.max(0, along) * (1 - d) ** 2;
      pairs += total * weight;
      total += weight;
      if (pairs >= 1) return 1;
    }
  }

  return pairs * (2 - pairs);
}
