import { type Current, minRollRadius, velocity, type Wind } from "./wind.js";

// The fog pattern still samples every texel. Only the spatial scale of the
// wind determines how many velocities we need, even as gusts come and go.
export function fogWindStep(wind: Wind, pixelSize: number): 1 | 2 | 3 {
  const size = Math.min(wind.width, wind.height);
  const samples = size / pixelSize;
  const radiusPixels = minRollRadius(wind) / pixelSize;
  if (size >= 680 && samples >= 160 && radiusPixels >= 54) return size >= 1020 ? 3 : 2;
  if (size >= 800 && samples >= 120 && radiusPixels >= 23) return 2;
  return 1;
}

export function collectNearby(field: Current[], y: number, out: Current[]): boolean {
  out.length = 0;
  for (const c of field) {
    if (Math.abs(y - c.y) < c.radius * 2.5) out.push(c);
  }

  return out.length > 0;
}

function cubic(a: number, b: number, c: number, d: number, t: number): number {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

export function createFogGrid(width: number, step: 2 | 3) {
  // Interleaved x/y velocities, with one extra sample on either side of
  // the interpolation interval. Reuse the rows for the life of this mask.
  const row = () => new Float64Array((Math.ceil(width / step) + 3) * 2);
  return { width, step, rows: [row(), row(), row(), row()] as const, line: row() };
}

export type FogGrid = ReturnType<typeof createFogGrid>;
type WriteVelocity = (col: number, row: number, vx: number, vy: number) => void;

function interpolateRow(grid: FogGrid, y: number, write: WriteVelocity): void {
  const { line, step, width } = grid;
  for (let x = 0; x < width; x++) {
    const i = 2 * Math.floor(x / step);
    const t = (x % step) / step;
    const vx = cubic(line[i] ?? 0, line[i + 2] ?? 0, line[i + 4] ?? 0, line[i + 6] ?? 0, t);
    const vy = cubic(line[i + 1] ?? 0, line[i + 3] ?? 0, line[i + 5] ?? 0, line[i + 7] ?? 0, t);
    write(x, y, vx, vy);
  }
}

export function sampleFogGrid(
  grid: FogGrid,
  field: Current[],
  dx: number,
  dy: number,
  height: number,
  write: WriteVelocity,
): void {
  const { step, line } = grid;
  const nearby: Current[] = [];

  function sample(row: number, target: Float64Array) {
    const y = row * dy;
    if (!collectNearby(field, y, nearby)) {
      target.fill(0);
      return;
    }

    for (let i = 0; i < target.length; i += 2) {
      const x = (i / 2 - 1) * step * dx;
      const flow = velocity(0, nearby, x, y);
      target[i] = flow.vx;
      target[i + 1] = flow.vy;
    }
  }

  let [a, b, c, d] = grid.rows;
  sample(-step, a);
  sample(0, b);
  sample(step, c);
  for (let y = 0; y < height; y++) {
    const t = (y % step) / step;
    if (t === 0) sample(y + 2 * step, d);
    for (let i = 0; i < line.length; i++) {
      line[i] = cubic(a[i] ?? 0, b[i] ?? 0, c[i] ?? 0, d[i] ?? 0, t);
    }

    interpolateRow(grid, y, write);
    if ((y + 1) % step === 0) [a, b, c, d] = [b, c, d, a];
  }
}
