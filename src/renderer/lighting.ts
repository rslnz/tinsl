import {
  beamAngles,
  beamBounds,
  beamLevels,
  projectBeam,
} from "../shared/geometry/lighting-geometry.js";
import { clockwise, type Strip, samePoint, strips } from "../shared/geometry/lighting-strips.js";
import type { DecorEffect, Lighting, Point2D } from "../shared/widget/schema.js";
import { hash, hexToRgb, lruGet, lruSet, noise, type RenderContext } from "./math.js";

function contour(pts: Point2D[], closed: boolean): Path2D {
  const path = new Path2D();
  for (const [x, y] of pts) path.lineTo(x, y);
  if (closed) path.closePath();
  return path;
}

function bounds(pts: Point2D[]) {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const [x, y] of pts) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }

  return { left, top, right, bottom };
}

function opacity(lighting: Lighting, rc: RenderContext, id: string): number {
  const strength = lighting.intensity / 100;
  if (lighting.motion === "off" || lighting.speed === 0 || lighting.depth === 0) return strength;

  const seed = hash(id);
  const phase = (seed % 4096) / 4096;
  const time = rc.seconds * (0.25 + lighting.speed * 0.025);
  const wave =
    lighting.motion === "pulse"
      ? (1 + Math.sin((time + phase) * Math.PI * 2)) / 2
      : flicker(time * 3, seed);
  return strength * (1 - (lighting.depth / 100) * (1 - wave));
}

function flicker(time: number, seed: number): number {
  // Sample brightness from elapsed time so frame rate and render order cannot affect the pattern.
  const slot = Math.floor(time);
  const start = noise(slot, seed) * 0.5;
  const duration = 0.18 + noise(slot, seed + 31) * 0.28;
  const at = (time - slot - start) / duration;
  if (at <= 0 || at >= 1) return 1;

  const depth = 0.15 + noise(slot, seed + 79) * 0.85;
  const dip = Math.min(at * 6, (1 - at) * 2, 1);
  return 1 - depth * dip;
}

function falloff(gradient: CanvasGradient, lighting: Lighting): void {
  const [r, g, b] = hexToRgb(lighting.color, [255, 255, 255]);
  const exponent = 1 + lighting.softness / 50;
  for (let i = 0; i <= 8; i++) {
    const distance = i / 8;
    const strength = (1 - distance) ** exponent;
    gradient.addColorStop(distance, `rgba(${r}, ${g}, ${b}, ${strength})`);
  }
}

function drawPoint(ctx: CanvasRenderingContext2D, lighting: Lighting, [x, y]: Point2D) {
  const radius = lighting.distance;
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  falloff(gradient, lighting);
  ctx.fillStyle = gradient;
  const axis = ((lighting.angle + 90) * Math.PI) / 180;
  const half = (lighting.beamAngle * Math.PI) / 360;
  const sector = new Path2D();
  if (lighting.beamAngle < 360) sector.moveTo(x, y);
  sector.arc(x, y, radius, axis - half, axis + half);
  sector.closePath();
  ctx.fill(sector);
}

function fillBeam(ctx: CanvasRenderingContext2D, pieces: Point2D[][]) {
  ctx.beginPath();
  for (const piece of pieces) {
    const first = piece[0];
    if (!first) continue;
    ctx.moveTo(...first);
    for (const point of piece) ctx.lineTo(...point);
    ctx.closePath();
  }

  ctx.fill();
}

function paintStrip(
  ctx: CanvasRenderingContext2D,
  strip: Strip,
  left: boolean,
  beam?: ReturnType<typeof projectBeam>,
) {
  const { points, closed, light } = strip;
  ctx.fillStyle = ctx.strokeStyle = light.color;
  const path = contour(points, closed);
  ctx.lineJoin = "round";
  const exponent = 1 + light.softness / 50;
  let previous = 0;
  for (const t of beamLevels) {
    const alpha = (1 - t) ** exponent;
    ctx.globalAlpha = (alpha - previous) / (1 - previous);
    previous = alpha;
    const distance = t * light.distance;
    if (closed) {
      // A single stroke handles concave corners and disappearing inner rings.
      ctx.lineWidth = 2 * distance;
      ctx.stroke(path);
    } else if (beam) {
      fillBeam(ctx, beam(t));
    }
  }

  if (!closed) return;
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = left === clockwise(points) ? "destination-out" : "destination-in";
  ctx.fill(path, "evenodd");
}

function cornerAngles(a: Strip, b: Strip, left: boolean) {
  const corner = a.points.at(-1),
    prev = a.points.at(-2),
    next = b.points[1];
  if (!corner || !prev || !next || !samePoint(corner, b.points[0])) return;
  const [x, y] = corner;
  const turn = left ? 1 : -1;
  const start = Math.atan2(y - prev[1], x - prev[0]) - (turn * Math.PI) / 2;
  const end = Math.atan2(next[1] - y, next[0] - x) - (turn * Math.PI) / 2;
  const tiltA = (beamAngles(a.light.tilt, a.light.spread).end * Math.PI) / 180;
  const tiltB = (-beamAngles(b.light.tilt, b.light.spread).start * Math.PI) / 180;
  const arc = turn * Math.atan2(Math.sin(end - start), Math.cos(end - start)) - tiltA - tiltB;
  if (arc < 0.001) return;
  return { x, y, turn, rotation: start + turn * tiltA, arc: Math.min(arc, 2 * Math.PI) };
}

function paintCorner(ctx: CanvasRenderingContext2D, a: Strip, b: Strip, left: boolean) {
  const angles = cornerAngles(a, b, left);
  if (!angles) return;
  const { x, y, turn, rotation, arc } = angles;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(1, turn);
  const color = ctx.createConicGradient(-0.01, 0, 0);
  color.addColorStop(0, a.light.color);
  color.addColorStop(Math.min(1, (arc + 0.01) / (2 * Math.PI)), b.light.color);

  paintSector(ctx, arc, a.light, b.light);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, Math.max(a.light.distance, b.light.distance), 0, arc);
  ctx.fill();
  ctx.restore();
}

function paintSector(ctx: CanvasRenderingContext2D, arc: number, a: Lighting, b: Lighting) {
  ctx.fillStyle = "#fff";
  const reachA = a.distance;
  const reachB = b.distance;
  const power = 1 + (a.softness + b.softness) / 100;
  let previous = 0;
  for (let i = 64; i > 0; i--) {
    const t = (i - 0.5) / 64;
    const alpha = (1 - t) ** power;
    ctx.globalAlpha = (alpha - previous) / (1 - previous);
    previous = alpha;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let j = 0; j <= 24; j++) {
      const f = j / 24;
      const d = t * ((1 - f) * reachA + f * reachB);
      ctx.lineTo(d * Math.cos(arc * f), d * Math.sin(arc * f));
    }

    ctx.closePath();
    ctx.fill();
  }
}

interface Glow {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  width: number;
  height: number;
}

const cacheByCanvas = new WeakMap<HTMLCanvasElement, Map<string, Glow>>();

function bake(rc: RenderContext, strip: Strip, left: boolean, next?: Strip): Glow | undefined {
  const { points, closed, light } = strip;
  const beam = closed ? undefined : projectBeam(points, left, light);
  const box = bounds(beam ? [...points, ...beamBounds(beam)] : points);
  const margin = Math.ceil(Math.max(closed ? light.distance : 0, next?.light.distance ?? 0)) + 2;
  const x = Math.max(0, Math.floor(box.left) - margin);
  const y = Math.max(0, Math.floor(box.top) - margin);
  const width = Math.min(rc.width, Math.ceil(box.right) + margin) - x;
  const height = Math.min(rc.height, Math.ceil(box.bottom) + margin) - y;
  if (width <= 0 || height <= 0) return;

  const scale = Math.min(1, Math.sqrt(524288 / (width * height)), 2048 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.scale(canvas.width / width, canvas.height / height);
  ctx.translate(-x, -y);
  paintStrip(ctx, strip, left, beam);
  if (next && strip.light.spread >= 0 && next.light.spread >= 0)
    paintCorner(ctx, strip, next, left);

  return { canvas, x, y, width, height };
}

function paintKey({ color, distance, softness, spread, tilt }: Lighting) {
  return [color, distance, softness, spread, tilt];
}

function drawStrip(rc: RenderContext, strip: Strip, left: boolean, next?: Strip) {
  const { ctx } = rc;

  const key = JSON.stringify([
    rc.width,
    rc.height,
    strip.points,
    strip.closed,
    left,
    paintKey(strip.light),
    next?.points[0],
    next?.points[1],
    next && paintKey(next.light),
  ]);
  let cache = cacheByCanvas.get(ctx.canvas);
  if (!cache) {
    cache = new Map();
    cacheByCanvas.set(ctx.canvas, cache);
  }

  let glow = lruGet(cache, key);
  if (!glow) {
    glow = bake(rc, strip, left, next);
    if (!glow) return;
    lruSet(cache, key, glow, 24);
  }

  ctx.drawImage(glow.canvas, glow.x, glow.y, glow.width, glow.height);
}

export function drawLighting(
  rc: RenderContext,
  effect: DecorEffect,
  pts: Point2D[],
  closed: boolean,
): void {
  const light = effect.lighting;
  if (!light || !pts[0]) return;
  const { ctx } = rc;
  if (pts.length === 1) {
    if (!light.intensity) return;
    ctx.save();
    ctx.globalAlpha *= opacity(light, rc, effect.id);
    drawPoint(ctx, light, pts[0]);
    ctx.restore();
    return;
  }

  const parts = strips(effect, light, pts, closed);
  for (const [index, strip] of parts.entries()) {
    const value = strip.light;
    if (!value.intensity || strip.points.length < 2) continue;

    ctx.save();
    ctx.globalAlpha *= opacity(value, rc, effect.id);
    const { left } = strip;
    const next = parts[index + 1] ?? (closed ? parts[0] : undefined);
    const joined = next && next !== strip && next.light.intensity && left === next.left;
    drawStrip(rc, strip, left, joined ? next : undefined);
    ctx.restore();
  }
}
