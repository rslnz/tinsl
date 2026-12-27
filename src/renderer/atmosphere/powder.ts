import { particleDrift } from "../../shared/widget/atmosphere-presets.js";
import type { AtmosphereLayer } from "../../shared/widget/schema.js";
import { noise, smoothstep } from "../math.js";
import {
  type AtmoParticle,
  type AtmoSim,
  lruGet,
  lruSet,
  type RenderContext,
} from "../render-cache.js";
import { groupStrength, particleGroups } from "./entrainment.js";
import type { AtmoConfig } from "./simulation.js";
import type { Current } from "./wind.js";

interface Packet {
  width: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  age: number;
  life: number;
  slip: number;
  tile: number;
}

interface Cell {
  x: number;
  y: number;
  vx: number;
  vy: number;
  mass: number;
  powder: number;
}

export interface Powder {
  drops: Packet[];
}

const KERNEL_RADIUS = 3;
const MAX_DENSE_CELLS = 16_384;
const MAX_PACKETS = 1500;

interface FlowGrid {
  cells: Cell[] | Map<string, Cell>;
  order: Cell[];
  spacing: number;
  stride: number;
}

function cellKey(i: number, j: number, stride: number): number {
  return (j + KERNEL_RADIUS) * stride + i + KERNEL_RADIUS;
}

function cellAt({ cells, stride }: FlowGrid, i: number, j: number): Cell | undefined {
  // Extreme aspect ratios can push the linear index beyond integer precision.
  return Array.isArray(cells) ? cells[cellKey(i, j, stride)] : cells.get(`${i},${j}`);
}

export function response(last: number, deviation: number, dt: number) {
  const target = smoothstep(0, 1, (deviation - 16) / 145);
  return last + (target - last) * (1 - Math.exp(-dt / (target > last ? 0.12 : 0.155)));
}

function deposit(p: Pick<AtmoParticle, "x" | "y" | "vx" | "vy">, grid: FlowGrid, amount: number) {
  const { cells, order, spacing, stride } = grid;
  const norm = Math.sqrt(400 + p.vx * p.vx + p.vy * p.vy);
  const x = p.x / spacing,
    y = p.y / spacing;
  // Keep loop counters incrementable at extreme virtual sizes.
  const right = Math.min(x + KERNEL_RADIUS, Number.MAX_SAFE_INTEGER);
  const bottom = Math.min(y + KERNEL_RADIUS, Number.MAX_SAFE_INTEGER);
  for (let j = Math.ceil(y - KERNEL_RADIUS); j <= bottom; j++)
    for (let i = Math.ceil(x - KERNEL_RADIUS); i <= right; i++) {
      const dx = i - x,
        dy = j - y;
      const along = (dx * p.vx + dy * p.vy) / norm;
      const f = 1 - 1.02 * (dx * dx + dy * dy) + 0.902 * along * along;
      if (f <= 0) continue;
      let cell = cellAt(grid, i, j);
      if (!cell) {
        cell = { x: i * spacing, y: j * spacing, vx: 0, vy: 0, mass: 0, powder: 0 };
        if (Array.isArray(cells)) cells[cellKey(i, j, stride)] = cell;
        else cells.set(`${i},${j}`, cell);
        // The seeded random sequence depends on the order in which cells appear.
        order.push(cell);
      }

      const mass = f * f * amount;
      cell.mass += mass;
      cell.vx += mass * p.vx;
      cell.vy += mass * p.vy;
    }
}

function flowGrid(
  cfg: AtmoConfig,
  layer: AtmosphereLayer,
  particles: AtmoParticle[],
  spacing: number,
): FlowGrid {
  const { width, height } = cfg;
  // Include both margins and the far edge for particles exactly on the boundary.
  const padding = 2 * KERNEL_RADIUS + 1;
  const stride = Math.ceil(width / spacing) + padding;
  const slots = stride * (Math.ceil(height / spacing) + padding);
  const grid: FlowGrid = {
    // Very wide or tall viewports need storage only for occupied cells.
    cells: slots > 0 && slots <= MAX_DENSE_CELLS ? new Array<Cell>(slots) : new Map(),
    order: [],
    spacing,
    stride,
  };
  const groups = particleGroups(
    particles.filter((p) => p.lift > 0.08),
    layer,
    width,
    height,
    spacing * 2.2,
  );
  for (const group of groups.cells.values())
    for (const { particle: p, speed } of group) {
      const divisor = Math.max(1, speed);
      const paired = groupStrength(groups, p.x, p.y, p.vx / divisor, p.vy / divisor);
      if (paired > 0) deposit(p, grid, (p.lift ?? 0) * paired);
    }

  return grid;
}

function evolve(p: Packet, grid: FlowGrid, dt: number) {
  const { spacing } = grid;
  const x = p.x / spacing,
    y = p.y / spacing;
  const i = Math.floor(x),
    j = Math.floor(y);
  let m = 0,
    vx = 0,
    vy = 0;
  for (let col = 0; col < 2; col++)
    for (let row = 0; row < 2; row++) {
      const a = i + col,
        b = j + row;
      const c = cellAt(grid, a, b);
      // Outside the grid the linear key can alias a different row.
      if (!c || c.x !== a * spacing) continue;
      const w = (1 - Math.abs(x - a)) * (1 - Math.abs(y - b));
      // Reuse the interpolation weights so a passing cloud suppresses new
      // powder gradually, even as it crosses a cell boundary.
      c.powder += w;
      m += c.mass * w;
      vx += c.vx * w;
      vy += c.vy * w;
    }

  // A persistent sideways drift spreads the trail without frame-to-frame jitter.
  const slip = p.slip * (0.35 + 0.65 * (p.age / p.life));
  const drag = (1 - Math.exp(-6 * dt)) / (m + 0.16);
  const dx = (vx - slip * vy - m * p.vx) * drag,
    dy = (vy + slip * vx - m * p.vy) * drag;
  p.angle += (p.vx * dy - p.vy * dx) / (p.vx * p.vx + p.vy * p.vy + 1600);
  const decay = Math.exp((-2 * dt * 0.16) / (m + 0.16));
  p.vx = (p.vx + dx) * decay;
  p.vy = (p.vy + dy) * decay;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
}

// Keep the size and lifetime of existing grains stable when gusts overlap.
export function localGust(field: readonly Current[], x: number, y: number) {
  let best: Current | undefined;
  let score = 0;
  for (const c of field) {
    const distance = ((x - c.x) / c.reach) ** 2 + ((y - c.y) / c.radius) ** 2;
    const weight = Math.max(0, 1 - distance / 6.25) ** 2 * (Math.abs(c.push) + Math.abs(c.spin));
    if (weight > score) {
      best = c;
      score = weight;
    }
  }

  return best;
}

function transport(state: Powder, grid: FlowGrid, dt: number) {
  let n = 0;
  for (const p of state.drops) {
    p.age += dt;
    if (p.age >= p.life) continue;
    evolve(p, grid, dt);
    state.drops[n++] = p;
  }

  state.drops.length = n;
}

function update(
  state: Powder,
  grid: FlowGrid,
  time: number,
  dt: number,
  seed: number,
  field: readonly Current[],
) {
  transport(state, grid, dt);
  if (!field.length) return;

  let k = Math.round(time * 1000) * 101;
  const rand = () => noise(k++, seed);
  // Share the remaining budget across the field. A hard stop alone lets the
  // first few cells consume every slot released by the previous frame.
  const rate = dt * 10.6 * (1 - state.drops.length / MAX_PACKETS);
  for (const c of grid.order) {
    if (state.drops.length >= MAX_PACKETS) break;
    const m = c.mass;
    const amount = (rate * m * smoothstep(0, 1, m / 1.2)) / ((1 + 0.31 * m) * (1 + c.powder));
    if (rand() >= amount) continue;
    const x = c.x + (rand() - 0.5) * grid.spacing,
      y = c.y + (rand() - 0.5) * grid.spacing;
    const source = localGust(field, x, y);
    if (!source) continue;
    state.drops.push({
      width: Math.max(4, Math.min(160, source.radius * 0.24)),
      x,
      y,
      vx: c.vx / m,
      vy: c.vy / m,
      angle: Math.atan2(c.vy, c.vx),
      age: 0,
      life: Math.min(1, 0.15 + source.period * 0.065) * (0.65 + 0.7 * rand()),
      slip: (rand() - 0.5) * 0.64,
      tile: Math.floor(rand() * 64),
    });
  }
}

function grainAtlas(rc: RenderContext, palette: readonly string[]) {
  const color = palette.join(",");
  const cached = lruGet(rc.cache.grain, color);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = 128 * 8;
  canvas.height = 64 * 8;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    let i = 0;
    const rand = () => noise(i++, 831);
    for (let k = 0; k < 64; k++)
      for (let j = 0; j < 16; j++) {
        const x = ((k % 8) + 0.5) * 128 + (rand() + rand() + rand() - 1.5) * 35;
        const y = (Math.floor(k / 8) + 0.5) * 64 + (rand() + rand() + rand() - 1.5) * 14;
        ctx.fillStyle = palette[(k * 16 + j) % palette.length] ?? "#ffffff";
        ctx.globalAlpha = 0.18 + 0.8 * rand() ** 2;
        ctx.beginPath();
        ctx.arc(x, y, 0.82 + 1.12 * rand(), 0, 2 * Math.PI);
        ctx.fill();
      }
  }

  lruSet(rc.cache.grain, color, canvas, 8);
  return canvas;
}

export function advancePowder(
  cfg: AtmoConfig,
  layer: AtmosphereLayer,
  sim: AtmoSim,
  field: readonly Current[],
  time: number,
  dt: number,
) {
  if (!particleDrift(layer) || !cfg.count || (!cfg.wind.gusts && !cfg.wind.swirl)) {
    sim.powder = undefined;
    return;
  }

  sim.powder ??= { drops: [] };
  const state = sim.powder;
  if (!field.length && !state.drops.length) return;

  const grid = flowGrid(
    cfg,
    layer,
    sim.particles,
    Math.max(16, Math.min(cfg.width, cfg.height) * 0.03),
  );
  update(state, grid, time, dt, layer.seed ?? 0, field);
}

export function drawPowder(
  rc: RenderContext,
  palette: readonly string[],
  state: Powder,
  opacity: number,
) {
  if (!state.drops.length) return;

  const sprite = grainAtlas(rc, palette);
  const { ctx } = rc;
  ctx.save();
  const { a, b, c, d, e, f } = ctx.getTransform();
  for (const p of state.drops) {
    const age = p.age / p.life;
    ctx.globalAlpha = opacity * smoothstep(0, 1, age * 5) * smoothstep(0, 1, (1 - age) / 0.78);
    ctx.setTransform(a, b, c, d, e, f);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    const w = p.width * (1.5 + age * 0.8),
      h = p.width * (0.62 + age);
    ctx.drawImage(
      sprite,
      (p.tile % 8) * 128,
      Math.floor(p.tile / 8) * 64,
      128,
      64,
      -w / 2,
      -h / 2,
      w,
      h,
    );
  }

  ctx.restore();
}
