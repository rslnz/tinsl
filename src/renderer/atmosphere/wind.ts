import {
  DYNAMIC_DEFAULTS,
  GUST_RANGES,
  gustRange,
  MAX_SPEED,
  windChances,
  windSettings,
} from "../../shared/widget/atmosphere-presets.js";
import type { AtmosphereLayer } from "../../shared/widget/schema.js";
import { noise, num } from "../math.js";

export interface Wind {
  left: number;
  top: number;
  width: number;
  height: number;
  seed: number;
  speed: number;
  range?: { limit: number; period: number; hold: number; path: ReturnType<typeof windPath> };
  gusts: number;
  swirl: number;
  ranges: ReturnType<typeof gustRanges>;
}

export interface AtmoConfig {
  width: number;
  height: number;
  seed: number;
  count: number;
  size: number;
  speed: number;
  wind: Wind;
  jitter: number;
  sway: number;
  spin: number;
  glow: number;
  baseOpacity: number;
  margin: number;
  spanX: number;
  spanY: number;
}

export interface Current {
  period: number;
  x: number;
  y: number;
  radius: number;
  reach: number;
  lean: number;
  bend: number;
  push: number;
  spin: number;
  rolls: { x: number; y: number; radius: number; spin: number }[];
}

export function wrapRange(value: number, span: number, offset: number) {
  return (((value % span) + span) % span) - offset;
}

export function windOf(layer: AtmosphereLayer, width: number, height: number, seed: number): Wind {
  const { gusts, swirl } = windSettings(layer);
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const [x, y] of layer.clipPath ?? []) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }

  const clip = !!layer.clipPath?.length;
  return {
    left: clip ? left * width : 0,
    top: clip ? top * height : 0,
    width: clip ? Math.max(1, (right - left) * width) : width,
    height: clip ? Math.max(1, (bottom - top) * height) : height,
    seed,
    speed: num(layer.wind, 0, -1200, 1200),
    range: layer.dynamicWind
      ? {
          limit: num(layer.windLimit, DYNAMIC_DEFAULTS.windLimit, 0, MAX_SPEED),
          period: num(layer.windPeriod, DYNAMIC_DEFAULTS.windPeriod, 1, 3600),
          hold: num(layer.windHold, DYNAMIC_DEFAULTS.windHold, 0, 3600),
          path: windPath(seed, windChances(layer)),
        }
      : undefined,
    gusts: num(gusts, 0, 0, 100) / 100,
    swirl: num(swirl, 0, 0, 100) / 100,
    ranges: gustRanges(layer, seed),
  };
}

function shuffle(values: number[], seed: number) {
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(noise(i, seed) * (i + 1));
    const a = values[i],
      b = values[j];
    if (a !== undefined && b !== undefined) {
      values[i] = b;
      values[j] = a;
    }
  }
}

// Two slots per percentage point allow even a 1% zone to be mirrored.
function windPath(seed: number, { calm, strong }: ReturnType<typeof windChances>) {
  const levels = Array.from({ length: 100 - calm }, (_, i) => {
    const v = noise(i, seed + 39);
    return i < strong ? 0.5 + 0.5 * v : 0.1 + 0.4 * v;
  });
  shuffle(levels, seed + 41);
  const shift = 1 + Math.floor(noise(0, seed + 42) * (levels.length - 1));
  const moving: number[] = [];
  for (const [i, right] of levels.entries()) {
    const left = -(levels[(i + shift) % levels.length] ?? right);
    if (noise(i, seed + 43) < 0.5) moving.push(right, left);
    else moving.push(left, right);
  }

  // Insert calm without breaking the ordering of opposite-direction pairs.
  const speeds: number[] = Array.from({ length: 200 }, (_, i) => (i < 2 * calm ? 0 : 1));
  shuffle(speeds, seed + 44);
  let next = 0;
  for (const [i, slot] of speeds.entries()) if (slot) speeds[i] = moving[next++] ?? 0;
  let sum = 0;
  const stops = speeds.map((speed) => {
    const start = sum;
    sum += speed;
    return { speed, start };
  });
  return { stops, sum };
}

export function background(w: Wind, t: number) {
  if (!w.range) return { speed: w.speed, offset: w.speed * t };
  const { period, limit, hold, path } = w.range;
  const duration = period + hold;
  const step = Math.floor(t / duration);
  const n = path.stops.length;
  const loops = Math.floor(step / n);
  const i = step - loops * n;
  const a = path.stops[i],
    b = path.stops[(i + 1) % n],
    first = path.stops[0];
  if (!a || !b || !first) return { speed: 0, offset: 0 };
  const elapsed = t - step * duration;
  const u = Math.min(1, elapsed / period);
  const diff = b.speed - a.speed;
  const speed = u === 1 ? b.speed : a.speed + diff * u * u * (3 - 2 * u);
  // Integral of smoothstep over a full transition is 1/2.
  const before =
    (loops * path.sum + a.start) * duration + (a.speed - first.speed) * (0.5 * period + hold);
  const during =
    period * (a.speed * u + diff * u ** 3 * (1 - 0.5 * u)) +
    b.speed * Math.max(0, elapsed - period);
  return { speed: speed * limit, offset: (before + during) * limit };
}

type Range = { lower: number; upper: number };
function sample(r: Range, v: number) {
  return r.lower + (r.upper - r.lower) * v;
}

function gustRanges(layer: AtmosphereLayer, seed: number) {
  const [strength, swirl, scale, duration, interval] = GUST_RANGES;
  const gap = gustRange(layer, interval);
  let cycle = 0;
  const starts = Array.from({ length: 128 }, (_, i) => {
    const start = cycle;
    cycle += sample(gap, noise(i, seed + 541));
    return start;
  });
  return {
    strength: gustRange(layer, strength),
    swirl: gustRange(layer, swirl),
    scale: gustRange(layer, scale),
    duration: gustRange(layer, duration),
    starts,
    cycle,
  };
}

function gustRolls({
  x,
  y,
  radius,
  reach,
  spin,
  age,
  direction,
  side,
  kind,
}: Pick<Current, "x" | "y" | "radius" | "reach" | "spin"> & {
  age: number;
  direction: number;
  side: number;
  kind: number;
}) {
  const rolls: Current["rolls"] = [];

  if (spin && kind > 0.18) {
    const release = kind > 0.78 ? Math.max(0, age - 0.45) ** 2 * 3 : 0;
    const front = x + direction * reach * (0.46 - release);
    rolls.push({ x: front, y: y + side * radius * (0.5 + release), radius: radius * 0.82, spin });
    if (kind > 0.45 && kind <= 0.78) {
      rolls.push({
        x: front - direction * 0.12 * reach,
        y: y - side * radius * 0.5,
        radius: radius * 0.72,
        spin: -spin * 0.88,
      });
    }
  }

  return rolls;
}

export function currentAt(w: Wind, t: number, i: number) {
  const size = Math.max(24, Math.min(w.width, w.height));
  const { starts, cycle, duration } = w.ranges;
  const round = Math.floor(i / starts.length);
  const start = round * cycle + (starts[i - round * starts.length] ?? 0);
  const id = w.seed + i * 137;
  const vary = (k: number) => noise(k, id);
  const period = sample(duration, vary(1));
  const age = Math.min(1, Math.max(0, (t - start) / period));

  const speed = background(w, start).speed;
  const direction = speed < 0 ? -1 : 1;
  const radius = (size * 0.23 * sample(w.ranges.scale, vary(8))) / 100;
  const strength = sample(w.ranges.strength, vary(9)) / 100;
  const swirl = sample(w.ranges.swirl, vary(11)) / 100;
  const phase = vary(12) * Math.PI * 2;
  const pulse = Math.sin(Math.PI * age) ** 2;

  const drift = direction * (age - 0.5) * Math.min(w.width * 1.35, period * (170 + 140 * vary(3)));
  const x = w.left + (direction < 0 ? 1 - vary(4) : vary(4)) * w.width + drift;
  const y =
    w.top + w.height * (0.12 + 0.76 * vary(5)) + radius * 0.25 * Math.sin(phase + age * 3.5);
  const reach = radius * (1.55 + 0.8 * vary(10) + 0.18 * Math.sin(phase + age * 5));
  const lean = direction * 0.32 * Math.sin(phase + age * 4);
  const bend = 0.3 * Math.cos(phase + age * 4.5);
  const side = vary(6) > 0.5 ? 1 : -1;
  const push = direction * 300 * strength * pulse;
  const spin = direction * side * swirl * pulse * Math.min(520, radius * 2.3);

  const rolls = gustRolls({ x, y, radius, reach, spin, age, direction, side, kind: vary(13) });
  return {
    x,
    y,
    radius,
    reach,
    lean,
    bend,
    push,
    spin: rolls.length ? spin * 0.15 : spin * 0.3,
    rolls,
    start,
    age,
    period,
  };
}

export function windField(w: Wind, t: number) {
  const currents: Current[] = [];
  if (!w.gusts && !w.swirl) return currents;
  // Seek directly to the latest start, then scan only potentially live gusts.
  const { starts, cycle, duration } = w.ranges;
  const round = Math.floor(t / cycle);
  const local = t - round * cycle;
  const next = starts.findIndex((s) => s > local);
  const last = round * starts.length + (next < 0 ? starts.length : next) - 1;
  for (let i = last; i >= last - Math.ceil(duration.upper); i--) {
    const gust = currentAt(w, t, i);
    if (t - gust.start >= duration.upper) break;
    if (gust.age > 0 && gust.age < 1) currents.push(gust);
  }

  return currents;
}

// All layers sample the air velocity in scene coordinates. Gravity and
// particle inertia are applied afterwards and never influence the field.
export function velocity(speed: number, currents: readonly Current[], x: number, y: number) {
  let vx = speed,
    vy = 0,
    energy = 0;
  for (const c of currents) {
    const dx = (x - c.x) / c.reach;
    if (Math.abs(dx) >= 2.5) continue;
    const across = (y - c.y) / c.radius;
    for (const roll of c.rolls) {
      const u = (x - roll.x) / roll.radius,
        v = (y - roll.y) / roll.radius;
      const falloff = 1 - u * u - v * v;
      if (falloff <= 0) continue;
      const rotation = roll.spin * falloff * falloff * 2.5;
      vx -= v * rotation;
      vy += u * rotation;
      energy = Math.max(energy, Math.min(1, Math.abs(rotation) / 500));
    }

    const outer = 1 - 0.16 * (dx * dx + across * across);
    if (outer <= 0) continue;

    // Blend the outer circulation into the prevailing wind between gusts.
    const outerPush = 0.19 * c.push;
    const wideSpin = 0.22 * c.spin * outer ** 3 + 4 * 0.16 * outerPush * across * outer;
    vx += outerPush * outer ** 2 - across * wideSpin;
    vy += (dx * wideSpin * c.radius) / c.reach;
    if (Math.abs(dx) >= 1) continue;
    const dy = across - dx * (c.lean + c.bend * dx);
    const d = dx * dx + dy * dy;
    if (d >= 1) continue;
    // The stream function has a broad return flow and a tighter rotating core.
    // Map velocity back through the curved coordinates to preserve area.
    const falloff = 1 - d;
    const spin = c.spin * falloff ** 3 * 3.6;
    const shear = spin + 4 * c.push * dy * falloff;
    const along = c.push * falloff ** 2 - dy * shear;
    vx += along;
    vy += ((dx * shear + along * (c.lean + 2 * c.bend * dx)) * c.radius) / c.reach;
    energy = Math.max(energy, Math.min(1, (Math.abs(spin) + Math.abs(along)) / 240));
  }

  return { vx, vy, energy };
}

export function midpointVelocity(
  speed: number,
  field: readonly Current[],
  x: number,
  y: number,
  dt: number,
) {
  const a = velocity(speed, field, x, y);
  return velocity(speed, field, x + (a.vx * dt) / 2, y + (a.vy * dt) / 2);
}
