import type { Point2D } from "../shared/index.js";
import { noise } from "./math.js";

export function createCanvas(
  width: number,
  height: number,
  opts?: CanvasRenderingContext2DSettings,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | undefined {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = opts ? canvas.getContext("2d", opts) : canvas.getContext("2d");
  return ctx ? { canvas, ctx } : undefined;
}

export function tracePath2D(
  points: readonly Point2D[],
  closed: boolean,
  scaleX = 1,
  scaleY = 1,
): Path2D {
  const path = new Path2D();
  for (const [x, y] of points) path.lineTo(x * scaleX, y * scaleY);
  if (closed) path.closePath();
  return path;
}

export function shiftPoints(points: readonly Point2D[], dx: number, dy: number): Point2D[] {
  return points.map(([x, y]): Point2D => [x + dx, y + dy]);
}

export function strokeSnowflake(
  c: CanvasRenderingContext2D,
  r: number,
  cy: number,
  branchAt: number,
  angle: number,
): void {
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    c.beginPath();
    c.moveTo(0, cy);
    c.lineTo(ca * r, cy + sa * r);
    const bx = ca * r * branchAt;
    const by = cy + sa * r * branchAt;
    const br = r * 0.3;
    c.moveTo(bx, by);
    c.lineTo(bx + Math.cos(a + angle) * br, by + Math.sin(a + angle) * br);
    c.moveTo(bx, by);
    c.lineTo(bx + Math.cos(a - angle) * br, by + Math.sin(a - angle) * br);
    c.stroke();
  }
}

export function drawGlintCross(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  alpha: number,
  color: string,
  lineWidth: number,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(x - radius, y);
  ctx.lineTo(x + radius, y);
  ctx.moveTo(x, y - radius);
  ctx.lineTo(x, y + radius);
  ctx.stroke();
  ctx.restore();
}

export function strokeCurve(
  ctx: CanvasRenderingContext2D,
  points: readonly Point2D[],
  color: string,
  weight: number,
): void {
  const first = points[0];
  if (!first) return;
  ctx.beginPath();
  ctx.moveTo(first[0], first[1]);
  for (let i = 1; i < points.length; i++) {
    const pt = points[i];
    if (pt) ctx.lineTo(pt[0], pt[1]);
  }

  ctx.strokeStyle = color;
  ctx.lineWidth = weight;
  ctx.stroke();
}

type SampledPoint = readonly [number, number, number, number, number];

export function sampleCurve(curve: readonly Point2D[], step = 3): SampledPoint[] {
  const out: SampledPoint[] = [];
  let acc = 0;

  for (let i = 1; i < curve.length; i++) {
    const prev = curve[i - 1];
    const curr = curve[i];
    if (!prev || !curr) continue;
    const dx = curr[0] - prev[0];
    const dy = curr[1] - prev[1];
    const seg = Math.hypot(dx, dy);
    if (seg < 0.001) continue;
    const nx = -dy / seg;
    const ny = dx / seg;
    const n = Math.max(1, Math.ceil(seg / step));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const t = k / n;
      out.push([prev[0] + dx * t, prev[1] + dy * t, nx, ny, acc + seg * t]);
    }

    acc += seg;
  }

  return out;
}

export function shapeCurve(
  curve: readonly Point2D[],
  shape: string | undefined,
  seed = 0,
  ampScale = 1,
): Point2D[] {
  if (!shape || shape === "straight") return [...curve];
  const pts = sampleCurve(curve, 3);
  if (pts.length < 2) return [...curve];
  const totalD = pts[pts.length - 1]?.[4] || 1;
  const ph1 = noise(13, seed) * Math.PI * 2;
  const ph2 = noise(29, seed) * Math.PI * 2;

  if (shape === "wave") {
    const f1 = 0.026 + noise(19, seed) * 0.018;
    const f2 = f1 * (1.7 + noise(23, seed) * 0.5);
    const amp = (5 + noise(31, seed) * 3.5) * ampScale;
    return pts.map(([x, y, nx, ny, d]) => {
      const env = Math.min(1, d / 22, (totalD - d) / 22);
      const wv = Math.sin(d * f1 + ph1) * 0.72 + Math.sin(d * f2 + ph2) * 0.28;
      const off = wv * amp * env;
      return [x + nx * off, y + ny * off];
    });
  }

  if (shape === "zigzag") {
    const period = 36 + noise(41, seed) * 26;
    const offset0 = noise(53, seed) * period;
    const amp = (5.5 + noise(59, seed) * 3.5) * ampScale;
    return pts.map(([x, y, nx, ny, d]) => {
      const env = Math.min(1, d / 20, (totalD - d) / 20);
      const u = ((((d + offset0) / period) % 1) + 1) % 1;
      const tri = 1 - 4 * Math.abs(u - 0.5);
      const soft = Math.tanh(tri * 1.4) / Math.tanh(1.4);
      const off = soft * amp * env;
      return [x + nx * off, y + ny * off];
    });
  }

  return [...curve];
}
