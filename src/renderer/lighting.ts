import { beamBounds, beamLevels, projectBeam } from "../shared/geometry/lighting-geometry.js";
import { cornerAngles, type Strip, strips } from "../shared/geometry/lighting-strips.js";
import { pointBounds } from "../shared/geometry/points.js";
import type { DecorEffect, Lighting, Point2D } from "../shared/widget/schema.js";
import { createCanvas, tracePath2D } from "./canvas.js";
import { hash, hexToRgb, noise, rgba } from "./math.js";
import {
  MAX_LIGHT_PIXELS,
  type RenderContext,
  rasterCoordinate,
  type Sprite,
} from "./render-cache.js";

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
  const rgb = hexToRgb(lighting.color, [255, 255, 255]);
  const exponent = 1 + lighting.softness / 50;
  for (let i = 0; i <= 8; i++) {
    const distance = i / 8;
    gradient.addColorStop(distance, rgba(rgb, (1 - distance) ** exponent));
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
  beam?: ReturnType<typeof projectBeam>,
) {
  const { points, closed, light } = strip;
  ctx.fillStyle = ctx.strokeStyle = light.color;
  const path = tracePath2D(points, closed);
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
  ctx.globalCompositeOperation = light.side === "outside" ? "destination-out" : "destination-in";
  ctx.fill(path, "evenodd");
}

type Corner = NonNullable<ReturnType<typeof cornerAngles>>;

function paintCorner(ctx: CanvasRenderingContext2D, a: Lighting, b: Lighting, angles: Corner) {
  const { x, y, turn, rotation, arc } = angles;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(1, turn);
  const color = ctx.createConicGradient(-0.01, 0, 0);
  color.addColorStop(0, a.color);
  color.addColorStop(Math.min(1, (arc + 0.01) / (2 * Math.PI)), b.color);

  ctx.fillStyle = color;
  paintSector(ctx, arc, a, b);
  ctx.restore();
}

function paintSector(ctx: CanvasRenderingContext2D, arc: number, a: Lighting, b: Lighting) {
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

function bake(strip: Strip, left: boolean, next?: Lighting, corner?: Corner): Sprite | undefined {
  const { points, closed, light } = strip;
  const beam = closed ? undefined : projectBeam(points, left, light);
  const box = pointBounds(beam ? [...points, ...beamBounds(beam)] : points);
  const inwardOnly = closed && !next && light.side === "inside";
  const margin = inwardOnly
    ? 2
    : Math.ceil(Math.max(closed || next ? light.distance : 0, next?.distance ?? 0)) + 2;
  const x = Math.floor(box.left) - margin;
  const y = Math.floor(box.top) - margin;
  const w = Math.ceil(box.right) + margin - x;
  const h = Math.ceil(box.bottom) + margin - y;
  if (w <= 0 || h <= 0) return;

  const scale = Math.min(1, Math.sqrt(MAX_LIGHT_PIXELS / (w * h)), 2048 / Math.max(w, h));
  const surface = createCanvas(Math.ceil(w * scale), Math.ceil(h * scale));
  if (!surface) return;
  const { canvas, ctx } = surface;

  ctx.scale(canvas.width / w, canvas.height / h);
  ctx.translate(-x, -y);
  paintStrip(ctx, strip, beam);
  if (next && corner) paintCorner(ctx, light, next, corner);

  return { canvas, x, y, w, h };
}

function paintKey({ color, distance, softness, spread, tilt }: Lighting) {
  return [color, distance, softness, spread, tilt];
}

export function prepareLightStrip(strip: Strip, left: boolean, next?: Strip) {
  const origin = pointBounds(strip.points);
  // A rounding error or -0 can flip a 180° turn. Use the same coordinates for
  // the key, the beam and the joint with the next strip.
  const local = ([x, y]: Point2D): Point2D => [
    rasterCoordinate(x - origin.left),
    rasterCoordinate(y - origin.top),
  ];
  const localStrip = { ...strip, points: strip.points.map(local) };
  let corner: Corner | undefined;
  if (next && strip.light.spread >= 0 && next.light.spread >= 0) {
    const points = next.points.slice(0, 2).map(local);
    corner = cornerAngles(localStrip, { ...next, points }, left);
  }

  const key = JSON.stringify([
    localStrip.points,
    strip.closed ? strip.light.side : left,
    paintKey(strip.light),
    corner && [corner.rotation, corner.arc],
    next && paintKey(next.light),
  ]);
  return { origin, localStrip, corner, key };
}

function drawStrip(rc: RenderContext, strip: Strip, left: boolean, next?: Strip) {
  const { ctx } = rc;
  const { origin, localStrip, corner, key } = prepareLightStrip(strip, left, next);
  const glow = rc.cache.lighting.getOrCreate(key, () =>
    bake(localStrip, left, next?.light, corner),
  );
  if (!glow) return;

  ctx.drawImage(glow.canvas, origin.left + glow.x, origin.top + glow.y, glow.w, glow.h);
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
