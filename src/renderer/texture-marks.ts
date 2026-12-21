import type { Textures } from "../shared/widget/textures.js";
import { hexToRgb } from "./math.js";

type Brush = CanvasRenderingContext2D;
type Random = () => number;

const TAU = 2 * Math.PI;

function fog(ctx: Brush, color: string, roughness: number, random: Random): void {
  const [r, g, b] = hexToRgb(color);
  ctx.scale(1, 0.45 + random() * 0.55);
  const mist = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  mist.addColorStop(0, `rgba(${r},${g},${b},${0.26 + roughness * 0.26})`);
  mist.addColorStop(0.55, `rgba(${r},${g},${b},0.14)`);
  mist.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = mist;
  ctx.fillRect(-1, -1, 2, 2);
}

function dust(ctx: Brush, color: string, roughness: number, random: Random): void {
  const grains = 3 + Math.round(roughness * 9);
  for (let i = 0; i < grains; i++) {
    const angle = random() * TAU;
    const distance = random() * 0.85;
    const width = 0.04 + random() ** 2 * 0.17;
    const x = Math.cos(angle) * distance;
    const y = Math.sin(angle) * distance;
    ctx.beginPath();
    ctx.ellipse(x, y, width, width * (0.52 + random() * 0.45), angle, 0, TAU);
    ctx.fillStyle = i % 4 === 0 ? "#1c1a1775" : color;
    ctx.fill();
  }
}

function scratches(ctx: Brush, color: string, roughness: number, random: Random): void {
  ctx.rotate(-0.31 + (random() - 0.5) * (0.2 + roughness * 2));
  const shine = ctx.createLinearGradient(-1, 0, 1, 0);
  shine.addColorStop(0, `${color}00`);
  shine.addColorStop(0.34, `${color}90`);
  shine.addColorStop(0.65, color);
  shine.addColorStop(1, `${color}00`);
  const arc = (random() - 0.5) * roughness * 0.4;
  ctx.beginPath();
  ctx.moveTo(-1, 0);
  ctx.quadraticCurveTo(0, arc, 1, 0);
  ctx.lineWidth = 0.015 + random() * 0.03 * roughness;
  ctx.strokeStyle = shine;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-0.75, 0.026);
  ctx.quadraticCurveTo(0, arc + 0.026, 0.9, 0.03);
  ctx.strokeStyle = "#15181c64";
  ctx.stroke();
}

const brushes = { fog, dust, scratches };
const sizes = { fog: 50, dust: 7, scratches: 33 };

export function textureMark(
  ctx: Brush,
  value: Textures,
  x: number,
  y: number,
  sceneScale: number,
  alpha: number,
  random: Random,
): void {
  const { profile, scale, roughness, color } = value;
  if (profile === "frost" || profile === "ice") return;

  const radius = sizes[profile] * (scale / 100) * sceneScale * (0.22 + random() ** 1.6 * 1.75);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius, radius);
  if (profile === "fog") ctx.rotate(random() * TAU);
  ctx.globalAlpha = alpha * (0.22 + random() * 0.78) * 0.8;
  brushes[profile](ctx, color, roughness / 100, random);
  ctx.restore();
}

export function frostVein(ctx: Brush, roughness: number, random: Random): void {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  const drift = (random() - 0.5) * 0.36;
  ctx.quadraticCurveTo(0.55, drift, 1, drift * 0.6);
  const branches = 5 + Math.floor(roughness * 7);
  for (let i = 1; i <= branches; i++) {
    const t = i / (branches + 1);
    const y = 2 * t * (1 - t) * drift + t * t * drift * 0.6;
    for (const side of [-1, 1]) {
      const length = (1 - t) ** 0.72 * (0.17 + random() * 0.27);
      const tipX = t + length * (0.42 + random() * 0.34);
      const tipY = y + length * side;
      ctx.moveTo(t, y);
      ctx.lineTo(tipX, tipY);
      for (let k = 1; k <= 3; k++) {
        const fraction = k / 4;
        const atX = t + (tipX - t) * fraction;
        const atY = y + (tipY - y) * fraction;
        ctx.moveTo(atX, atY);
        ctx.lineTo(atX + length * (1 - fraction) * 0.48, atY + side * length * 0.13);
      }
    }
  }

  ctx.stroke();
}

type Point = readonly [number, number];

function splitCell(cell: Point[], site: Point, neighbor: Point): Point[] {
  const [x, y] = site;
  const dx = neighbor[0] - x;
  const dy = neighbor[1] - y;
  const mid = (dx * dx + dy * dy) / 2;
  const result: Point[] = [];
  for (let i = 0; i < cell.length; i++) {
    const from = cell[i];
    const to = cell[(i + 1) % cell.length];
    if (!from || !to) continue;

    const a = (from[0] - x) * dx + (from[1] - y) * dy - mid;
    const b = (to[0] - x) * dx + (to[1] - y) * dy - mid;
    if (a <= 0) result.push(from);
    if (a > 0 === b > 0) continue;

    const t = a / (a - b);
    result.push([from[0] + t * (to[0] - from[0]), from[1] + t * (to[1] - from[1])]);
  }

  return result;
}

function paintCell(ctx: Brush, cell: Point[], site: Point, color: string, random: Random): void {
  const first = cell[0];
  const last = cell.at(-1);
  if (!first || !last || cell.length < 3) return;

  const light = ctx.createLinearGradient(first[0], first[1], site[0], site[1]);
  light.addColorStop(0, random() > 0.4 ? "#eefbff87" : "#3a667d60");
  light.addColorStop(1, `${color}${random() > 0.4 ? "20" : "63"}`);
  ctx.beginPath();
  ctx.moveTo(first[0], first[1]);
  for (const [x, y] of cell) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = light;
  ctx.fill();

  ctx.strokeStyle = "#25536770";
  ctx.lineWidth = 0.021;
  ctx.stroke();
  const tip = cell[Math.floor(random() * cell.length)];
  if (!tip) return;

  ctx.beginPath();
  ctx.moveTo(last[0], last[1]);
  ctx.lineTo(first[0], first[1]);
  ctx.lineTo(site[0], site[1]);
  ctx.lineTo(tip[0], tip[1]);
  ctx.strokeStyle = "#effbff99";
  ctx.lineWidth = 0.012;
  ctx.stroke();
}

function iceCell(grid: Point[][], x: number, y: number, site: Point): Point[] {
  let polygon: Point[] = [
    [x - 4, y - 4],
    [x, y - 4],
    [x, y],
    [x - 4, y],
  ];
  for (let j = y - 2; j <= y + 2; j++) {
    for (let i = x - 2; i <= x + 2; i++) {
      const neighbor = grid[j]?.[i];
      if (neighbor && neighbor !== site) polygon = splitCell(polygon, site, neighbor);
    }
  }

  return polygon;
}

export function iceFacets(
  ctx: Brush,
  width: number,
  height: number,
  size: number,
  value: Textures,
  random: Random,
): void {
  const step = Math.max(size, width / 75, height / 75);
  const columns = Math.ceil(width / step) + 4;
  const rows = Math.ceil(height / step) + 4;
  const jitter = 0.65 + value.roughness / 400;
  const grid = Array.from({ length: rows }, (_, y) =>
    Array.from(
      { length: columns },
      (_, x): Point => [x - 2 + (random() - 0.5) * jitter, y - 2 + (random() - 0.5) * jitter],
    ),
  );

  ctx.save();
  ctx.scale(step, step);
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < columns - 1; x++) {
      const site = grid[y]?.[x];
      if (!site) continue;

      const polygon = iceCell(grid, x, y, site);
      paintCell(ctx, polygon, site, value.color, random);
    }
  }

  ctx.restore();
}
