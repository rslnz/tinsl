import { particleDrift } from "../../shared/widget/atmosphere-presets.js";
import type { AtmosphereLayer } from "../../shared/widget/schema.js";
import {
  type AtmoParticle,
  type AtmoSim,
  lruGet,
  lruSet,
  noise,
  type RenderContext,
  smoothstep,
} from "../math.js";
import { groupStrength, particleGroups } from "./entrainment.js";

import type { AtmoConfig, Current } from "./wind.js";

interface Packet {
  width: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  age: number;
  life: number;
  tile: number;
}
interface Cell {
  x: number;
  y: number;
  vx: number;
  vy: number;
  mass: number;
}
export interface Powder {
  drops: Packet[];
}

export function response(last: number, deviation: number, dt: number) {
  const target = smoothstep(0, 1, (deviation - 16) / 145);
  return last + (target - last) * (1 - Math.exp(-dt / (target > last ? 0.12 : 0.155)));
}

function deposit(
  p: Pick<AtmoParticle, "x" | "y" | "vx" | "vy">,
  cells: Map<number, Cell>,
  spacing: number,
  stride: number,
  amount: number,
) {
  const norm = Math.sqrt(400 + p.vx * p.vx + p.vy * p.vy);
  const x = p.x / spacing,
    y = p.y / spacing;
  for (let j = Math.ceil(y - 3); j <= y + 3; j++)
    for (let i = Math.ceil(x - 3); i <= x + 3; i++) {
      const dx = i - x,
        dy = j - y;
      const along = (dx * p.vx + dy * p.vy) / norm;
      const f = 1 - 1.02 * (dx * dx + dy * dy) + 0.902 * along * along;
      if (f <= 0) continue;
      const key = j * stride + i;
      const cell = cells.get(key) ?? { x: i * spacing, y: j * spacing, vx: 0, vy: 0, mass: 0 };
      const mass = f * f * amount;
      cell.mass += mass;
      cell.vx += mass * p.vx;
      cell.vy += mass * p.vy;
      cells.set(key, cell);
    }
}

function flowGrid(
  rc: AtmoConfig,
  layer: AtmosphereLayer,
  particles: AtmoParticle[],
  spacing: number,
) {
  const cells = new Map<number, Cell>();
  const { width, height } = rc;
  const stride = Math.ceil(width / spacing) + 10;
  const groups = particleGroups(
    particles.filter((p) => p.lift > 0.08),
    layer,
    width,
    height,
    spacing * 2.2,
  );
  for (const group of groups.cells.values())
    for (const p of group) {
      const speed = Math.max(1, Math.hypot(p.vx, p.vy));
      const paired = groupStrength(groups, p.x, p.y, p.vx / speed, p.vy / speed);
      if (paired > 0) deposit(p, cells, spacing, stride, (p.lift ?? 0) * paired);
    }

  return { cells, stride, spacing };
}

function evolve(p: Packet, grid: ReturnType<typeof flowGrid>, dt: number) {
  const { spacing, stride, cells } = grid;
  const x = p.x / spacing,
    y = p.y / spacing;
  const i = Math.floor(x),
    j = Math.floor(y);
  let m = 0,
    vx = 0,
    vy = 0;
  for (let a = i; a <= i + 1; a++)
    for (let b = j; b <= j + 1; b++) {
      const c = cells.get(b * stride + a);
      // Outside the grid the linear key can alias a different row.
      if (!c || c.x !== a * spacing) continue;
      const w = (1 - Math.abs(x - a)) * (1 - Math.abs(y - b));
      m += c.mass * w;
      vx += c.vx * w;
      vy += c.vy * w;
    }

  const drag = (1 - Math.exp(-14 * dt)) / (m + 0.16);
  const dx = (vx - m * p.vx) * drag,
    dy = (vy - m * p.vy) * drag;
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

function transport(state: Powder, grid: ReturnType<typeof flowGrid>, dt: number) {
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
  grid: ReturnType<typeof flowGrid>,
  time: number,
  dt: number,
  seed: number,
  field: readonly Current[],
) {
  transport(state, grid, dt);
  let k = Math.round(time * 1000) * 101;
  const rand = () => noise(k++, seed);
  for (const c of grid.cells.values()) {
    if (state.drops.length >= 1500) break;
    const m = c.mass;
    const amount = (dt * 10.6 * m * smoothstep(0, 1, m / 1.2)) / (1 + 0.31 * m);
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
      life: source.period * (0.065 + 0.065 * rand()),
      tile: Math.floor(rand() * 64),
    });
  }
}

function grainAtlas(rc: RenderContext, palette: readonly string[]) {
  const color = palette.join(",");
  const cached = lruGet(rc.cache.grain, color);
  if (cached) return cached;
  const canvas = atlas(palette);
  lruSet(rc.cache.grain, color, canvas, 8);
  return canvas;
}

function atlas(palette: readonly string[]) {
  const canvas = document.createElement("canvas");
  canvas.width = 128 * 8;
  canvas.height = 64 * 8;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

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
  const sprite = grainAtlas(rc, palette);
  const { ctx } = rc;
  ctx.save();
  const base = ctx.getTransform();
  for (const p of state.drops) {
    const age = p.age / p.life;
    ctx.globalAlpha = opacity * smoothstep(0, 1, age * 5) * smoothstep(0, 1, (1 - age) / 0.78);
    ctx.setTransform(base);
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
