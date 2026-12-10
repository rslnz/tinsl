import { type LoadedImage, resolveImageFrame } from "./animated-image.js";
import {
  hexToRgb,
  type ImageSprite,
  type RenderCache,
  type RenderContext,
  type Sprite,
} from "./math.js";

type BulbDrawer = (
  c: CanvasRenderingContext2D,
  size: number,
  color: string,
  blur: number,
  scale: number,
) => void;

function drawHangString(c: CanvasRenderingContext2D, size: number, endY: number): void {
  c.strokeStyle = "#d9c79e";
  c.lineWidth = Math.max(1, size * 0.045);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(0, size * endY);
  c.stroke();
}

function drawClassicBulb(
  c: CanvasRenderingContext2D,
  size: number,
  color: string,
  blur: number,
  scale: number,
): void {
  c.fillStyle = "#496051";
  c.fillRect(-size * 0.13, -1, size * 0.26, size * 0.3);
  c.shadowColor = color;
  c.shadowBlur = blur * scale;
  const length = size * 0.75;
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(0, length * 0.78, size * 0.21, length * 0.48, 0, 0, Math.PI * 2);
  c.fill();
  c.shadowBlur = 0;
  c.fillStyle = "#fff5dc";
  c.beginPath();
  c.ellipse(-size * 0.03, length * 0.7, size * 0.075, length * 0.28, 0, 0, Math.PI * 2);
  c.fill();
}

function drawRoundBulb(
  c: CanvasRenderingContext2D,
  size: number,
  color: string,
  blur: number,
  scale: number,
): void {
  c.fillStyle = "#496051";
  c.fillRect(-size * 0.14, -1, size * 0.28, size * 0.24);
  const r = size * 0.36;
  const cy = size * 0.2 + r;
  c.shadowColor = color;
  c.shadowBlur = blur * scale;
  c.fillStyle = color;
  c.beginPath();
  c.arc(0, cy, r, 0, Math.PI * 2);
  c.fill();
  c.shadowBlur = 0;
  c.fillStyle = "#fff7e4";
  c.beginPath();
  c.arc(-r * 0.24, cy - r * 0.22, r * 0.34, 0, Math.PI * 2);
  c.fill();
}

function drawStarBulb(
  c: CanvasRenderingContext2D,
  size: number,
  color: string,
  blur: number,
  scale: number,
): void {
  const cy = size * 0.56;
  const rOut = size * 0.48;
  const rIn = size * 0.2;
  c.shadowColor = color;
  c.shadowBlur = blur * scale;
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? rIn : rOut;
    if (i) c.lineTo(Math.cos(a) * r, cy + Math.sin(a) * r);
    else c.moveTo(Math.cos(a) * r, cy + Math.sin(a) * r);
  }

  c.closePath();
  c.fill();
  c.shadowBlur = 0;
  c.fillStyle = "#fff9e8";
  c.beginPath();
  c.arc(0, cy, rIn * 0.72, 0, Math.PI * 2);
  c.fill();
}

function drawIcicleBulb(
  c: CanvasRenderingContext2D,
  size: number,
  color: string,
  blur: number,
  scale: number,
): void {
  c.fillStyle = "#496051";
  c.fillRect(-size * 0.13, -1, size * 0.26, size * 0.22);
  c.shadowColor = color;
  c.shadowBlur = blur * scale;
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, size * 0.16);
  c.lineTo(size * 0.2, size * 0.44);
  c.lineTo(0, size * 1.15);
  c.lineTo(-size * 0.2, size * 0.44);
  c.closePath();
  c.fill();
  c.shadowBlur = 0;
  c.fillStyle = "#fff9ec";
  c.beginPath();
  c.moveTo(0, size * 0.24);
  c.lineTo(size * 0.08, size * 0.44);
  c.lineTo(0, size * 0.85);
  c.lineTo(-size * 0.06, size * 0.44);
  c.closePath();
  c.fill();
}

function drawSnowflakeBulb(
  c: CanvasRenderingContext2D,
  size: number,
  color: string,
  blur: number,
  scale: number,
): void {
  const cy = size * 0.56;
  const r = size * 0.46;
  c.shadowColor = color;
  c.shadowBlur = blur * scale;
  c.strokeStyle = color;
  c.lineWidth = Math.max(1.2, size * 0.085);
  c.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    c.beginPath();
    c.moveTo(0, cy);
    c.lineTo(ca * r, cy + sa * r);
    const bx = ca * r * 0.58;
    const by = cy + sa * r * 0.58;
    const br = r * 0.3;
    c.moveTo(bx, by);
    c.lineTo(bx + Math.cos(a + 0.7) * br, by + Math.sin(a + 0.7) * br);
    c.moveTo(bx, by);
    c.lineTo(bx + Math.cos(a - 0.7) * br, by + Math.sin(a - 0.7) * br);
    c.stroke();
  }

  c.shadowBlur = 0;
  c.fillStyle = "#ffffff";
  c.beginPath();
  c.arc(0, cy, size * 0.1, 0, Math.PI * 2);
  c.fill();
}

function drawLanternBulb(
  c: CanvasRenderingContext2D,
  size: number,
  color: string,
  blur: number,
  scale: number,
): void {
  c.fillStyle = "#496051";
  c.fillRect(-size * 0.16, -1, size * 0.32, size * 0.16);
  c.shadowColor = color;
  c.shadowBlur = blur * scale;
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(-size * 0.27, size * 0.14, size * 0.54, size * 0.78, size * 0.18);
  c.fill();
  c.shadowBlur = 0;
  c.fillStyle = "#fff8e4";
  c.beginPath();
  c.roundRect(-size * 0.12, size * 0.26, size * 0.24, size * 0.54, size * 0.08);
  c.fill();
  c.fillStyle = "#3a4c40";
  c.fillRect(-size * 0.28, size * 0.14, size * 0.56, size * 0.09);
  c.fillRect(-size * 0.28, size * 0.85, size * 0.56, size * 0.09);
}

function drawStockingBulb(
  c: CanvasRenderingContext2D,
  size: number,
  color: string,
  blur: number,
  scale: number,
): void {
  c.strokeStyle = "#d9c79e";
  c.lineWidth = Math.max(1.1, size * 0.05);
  c.beginPath();
  c.arc(size * 0.05, size * 0.05, size * 0.055, 0, Math.PI * 2);
  c.stroke();

  const stockingPath = () => {
    c.beginPath();
    c.moveTo(-size * 0.11, size * 0.22);
    c.lineTo(size * 0.23, size * 0.22);
    c.lineTo(size * 0.23, size * 0.72);
    c.quadraticCurveTo(size * 0.23, size * 1.02, -size * 0.05, size * 1.04);
    c.lineTo(-size * 0.22, size * 1.04);
    c.arc(-size * 0.22, size * 0.87, size * 0.17, Math.PI / 2, Math.PI * 1.5);
    c.lineTo(-size * 0.11, size * 0.7);
    c.closePath();
  };

  c.shadowColor = color;
  c.shadowBlur = blur * scale;
  c.fillStyle = color;
  stockingPath();
  c.fill();
  c.shadowBlur = 0;

  c.save();
  stockingPath();
  c.clip();
  c.fillStyle = "rgba(255,250,240,0.45)";
  c.beginPath();
  c.arc(-size * 0.36, size * 0.87, size * 0.14, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.arc(size * 0.24, size * 0.88, size * 0.13, 0, Math.PI * 2);
  c.fill();
  c.restore();

  c.fillStyle = "#f7f9fc";
  c.beginPath();
  c.roundRect(-size * 0.16, size * 0.09, size * 0.44, size * 0.19, size * 0.08);
  c.fill();
}

function drawCandycaneBulb(
  c: CanvasRenderingContext2D,
  size: number,
  color: string,
  blur: number,
  scale: number,
): void {
  const rMid = size * 0.21;
  const halfW = Math.max(1.6, size * 0.095);
  const rOut = rMid + halfW;
  const rIn = Math.max(1, rMid - halfW);
  const cy = size * 0.32;
  const yBot = size * 0.96;

  const caneOutline = () => {
    c.beginPath();
    c.arc(0, cy, rOut, Math.PI, 0, false);
    c.lineTo(rOut, yBot);
    c.arc(rMid, yBot, halfW, 0, Math.PI, false);
    c.lineTo(rIn, cy);
    c.arc(0, cy, rIn, 0, Math.PI, true);
    c.arc(-rMid, cy, halfW, 0, Math.PI, false);
    c.closePath();
  };

  c.shadowColor = color;
  c.shadowBlur = blur * scale;
  c.fillStyle = "#fffaf4";
  caneOutline();
  c.fill();
  c.shadowBlur = 0;

  c.save();
  caneOutline();
  c.clip();
  c.strokeStyle = color;
  c.lineWidth = Math.max(1.5, size * 0.095);
  const step = size * 0.19;
  for (let d = -size * 0.6; d <= size * 1.4; d += step) {
    c.beginPath();
    c.moveTo(-size * 0.5, d);
    c.lineTo(size * 0.5, d - size * 0.38);
    c.stroke();
  }

  c.restore();
}

function drawCandyBulb(
  c: CanvasRenderingContext2D,
  size: number,
  color: string,
  blur: number,
  scale: number,
): void {
  drawHangString(c, size, 0.34);
  c.save();
  c.translate(0, size * 0.56);
  c.rotate(-0.35);
  c.shadowColor = color;
  c.shadowBlur = blur * scale;
  c.fillStyle = color;

  for (const sgn of [-1, 1]) {
    c.beginPath();
    c.moveTo(sgn * size * 0.21, 0);
    c.lineTo(sgn * size * 0.45, -size * 0.17);
    c.lineTo(sgn * size * 0.41, 0);
    c.lineTo(sgn * size * 0.45, size * 0.17);
    c.closePath();
    c.fill();
  }

  const ovalPath = () => {
    c.beginPath();
    c.ellipse(0, 0, size * 0.26, size * 0.2, 0, 0, Math.PI * 2);
  };

  ovalPath();
  c.fill();
  c.shadowBlur = 0;

  c.save();
  ovalPath();
  c.clip();
  c.strokeStyle = "#fff8ee";
  c.lineWidth = Math.max(1.2, size * 0.065);
  c.beginPath();
  c.moveTo(-size * 0.11, -size * 0.22);
  c.quadraticCurveTo(-size * 0.03, 0, -size * 0.11, size * 0.22);
  c.stroke();
  c.beginPath();
  c.moveTo(size * 0.08, -size * 0.22);
  c.quadraticCurveTo(size * 0.16, 0, size * 0.08, size * 0.22);
  c.stroke();
  c.restore();
  c.restore();
}

function drawTreeBulb(
  c: CanvasRenderingContext2D,
  size: number,
  color: string,
  blur: number,
  scale: number,
): void {
  drawHangString(c, size, 0.1);
  c.fillStyle = "#6d4c3d";
  c.beginPath();
  c.roundRect(-size * 0.08, size * 0.87, size * 0.16, size * 0.19, [
    0,
    0,
    size * 0.03,
    size * 0.03,
  ]);
  c.fill();

  c.shadowColor = color;
  c.shadowBlur = blur * scale;
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, size * 0.14);
  c.lineTo(size * 0.23, size * 0.44);
  c.lineTo(size * 0.12, size * 0.44);
  c.lineTo(size * 0.33, size * 0.68);
  c.lineTo(size * 0.2, size * 0.68);
  c.lineTo(size * 0.41, size * 0.9);
  c.lineTo(-size * 0.41, size * 0.9);
  c.lineTo(-size * 0.2, size * 0.68);
  c.lineTo(-size * 0.33, size * 0.68);
  c.lineTo(-size * 0.12, size * 0.44);
  c.lineTo(-size * 0.23, size * 0.44);
  c.closePath();
  c.fill();
  c.shadowBlur = 0;

  c.fillStyle = "#ffe58a";
  c.beginPath();
  c.arc(0, size * 0.12, size * 0.07, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#fff7e4";
  for (const [ox, oy] of [
    [-0.07, 0.46],
    [0.11, 0.62],
    [-0.14, 0.78],
    [0.13, 0.8],
  ] as const) {
    c.beginPath();
    c.arc(size * ox, size * oy, Math.max(1, size * 0.042), 0, Math.PI * 2);
    c.fill();
  }
}

function drawGingerbreadBulb(
  c: CanvasRenderingContext2D,
  size: number,
  color: string,
  blur: number,
  scale: number,
): void {
  drawHangString(c, size, 0.08);
  c.shadowColor = color;
  c.shadowBlur = blur * scale;
  c.fillStyle = color;
  c.strokeStyle = color;
  c.lineCap = "round";

  c.beginPath();
  c.arc(0, size * 0.26, size * 0.19, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.roundRect(-size * 0.15, size * 0.42, size * 0.3, size * 0.35, size * 0.09);
  c.fill();
  c.lineWidth = Math.max(2, size * 0.135);
  c.beginPath();
  c.moveTo(-size * 0.33, size * 0.5);
  c.lineTo(size * 0.33, size * 0.5);
  c.stroke();
  c.beginPath();
  c.moveTo(-size * 0.08, size * 0.73);
  c.lineTo(-size * 0.19, size * 1.0);
  c.stroke();
  c.beginPath();
  c.moveTo(size * 0.08, size * 0.73);
  c.lineTo(size * 0.19, size * 1.0);
  c.stroke();
  c.shadowBlur = 0;

  c.fillStyle = "#fff8ee";
  const eyeR = Math.max(1, size * 0.03);
  const btnR = Math.max(1.1, size * 0.036);
  for (const [dx, dy, r] of [
    [-0.072, 0.205, eyeR],
    [0.072, 0.205, eyeR],
    [0, 0.54, btnR],
    [0, 0.66, btnR],
  ] as const) {
    c.beginPath();
    c.arc(size * dx, size * dy, r, 0, Math.PI * 2);
    c.fill();
  }

  c.strokeStyle = "#fff8ee";
  c.lineWidth = Math.max(1, size * 0.03);
  c.beginPath();
  c.arc(0, size * 0.29, size * 0.07, 0.38, Math.PI - 0.38);
  c.stroke();
}

function drawGiftBulb(
  c: CanvasRenderingContext2D,
  size: number,
  color: string,
  blur: number,
  scale: number,
): void {
  drawHangString(c, size, 0.14);
  const boxPath = () => {
    c.beginPath();
    c.roundRect(-size * 0.33, size * 0.27, size * 0.66, size * 0.66, size * 0.08);
  };

  c.shadowColor = color;
  c.shadowBlur = blur * scale;
  c.fillStyle = color;
  boxPath();
  c.fill();
  c.shadowBlur = 0;

  c.save();
  boxPath();
  c.clip();
  c.fillStyle = "#fff6e5";
  c.fillRect(-size * 0.065, size * 0.27, size * 0.13, size * 0.66);
  c.fillRect(-size * 0.33, size * 0.535, size * 0.66, size * 0.13);
  c.restore();

  c.strokeStyle = "#fff6e5";
  c.lineWidth = Math.max(1.3, size * 0.06);
  c.beginPath();
  c.ellipse(-size * 0.11, size * 0.18, size * 0.1, size * 0.065, -0.35, 0, Math.PI * 2);
  c.stroke();
  c.beginPath();
  c.ellipse(size * 0.11, size * 0.18, size * 0.1, size * 0.065, 0.35, 0, Math.PI * 2);
  c.stroke();
}

function drawBellBulb(
  c: CanvasRenderingContext2D,
  size: number,
  color: string,
  blur: number,
  scale: number,
): void {
  c.strokeStyle = "#d9c79e";
  c.lineWidth = Math.max(1.2, size * 0.055);
  c.beginPath();
  c.arc(0, size * 0.08, size * 0.07, 0, Math.PI * 2);
  c.stroke();
  c.fillStyle = "#ffe9a8";
  c.beginPath();
  c.arc(0, size * 0.94, size * 0.09, 0, Math.PI * 2);
  c.fill();

  c.shadowColor = color;
  c.shadowBlur = blur * scale;
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, size * 0.15);
  c.bezierCurveTo(size * 0.25, size * 0.15, size * 0.26, size * 0.64, size * 0.39, size * 0.84);
  c.quadraticCurveTo(size * 0.41, size * 0.9, size * 0.31, size * 0.9);
  c.lineTo(-size * 0.31, size * 0.9);
  c.quadraticCurveTo(-size * 0.41, size * 0.9, -size * 0.39, size * 0.84);
  c.bezierCurveTo(-size * 0.26, size * 0.64, -size * 0.25, size * 0.15, 0, size * 0.15);
  c.closePath();
  c.fill();
  c.shadowBlur = 0;

  c.strokeStyle = "rgba(255,248,228,0.65)";
  c.lineWidth = Math.max(1.2, size * 0.055);
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(-size * 0.12, size * 0.29);
  c.quadraticCurveTo(-size * 0.19, size * 0.55, -size * 0.24, size * 0.75);
  c.stroke();
}

function drawSnowmanBulb(
  c: CanvasRenderingContext2D,
  size: number,
  color: string,
  blur: number,
  scale: number,
): void {
  drawHangString(c, size, 0.09);
  c.shadowColor = color;
  c.shadowBlur = blur * scale;
  c.fillStyle = "#f4f8ff";
  c.beginPath();
  c.arc(0, size * 0.82, size * 0.24, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.arc(0, size * 0.47, size * 0.175, 0, Math.PI * 2);
  c.fill();
  c.shadowBlur = 0;

  c.fillStyle = "#333b4d";
  c.beginPath();
  c.roundRect(-size * 0.21, size * 0.255, size * 0.42, size * 0.055, size * 0.025);
  c.fill();
  c.beginPath();
  c.roundRect(-size * 0.13, size * 0.09, size * 0.26, size * 0.17, [
    size * 0.035,
    size * 0.035,
    0,
    0,
  ]);
  c.fill();
  c.fillStyle = "rgba(255,255,255,0.16)";
  c.fillRect(-size * 0.1, size * 0.11, size * 0.045, size * 0.1);
  c.fillStyle = color;
  c.fillRect(-size * 0.13, size * 0.21, size * 0.26, size * 0.048);

  c.beginPath();
  c.roundRect(-size * 0.165, size * 0.595, size * 0.33, size * 0.075, size * 0.035);
  c.fill();
  c.beginPath();
  c.roundRect(size * 0.06, size * 0.64, size * 0.07, size * 0.15, size * 0.032);
  c.fill();

  c.fillStyle = "#232834";
  const er = Math.max(0.95, size * 0.028);
  for (const [dx, dy] of [
    [-0.062, 0.43],
    [0.062, 0.43],
    [0, 0.77],
    [0, 0.89],
  ] as const) {
    c.beginPath();
    c.arc(size * dx, size * dy, er, 0, Math.PI * 2);
    c.fill();
  }

  c.fillStyle = "#ff8c3a";
  c.beginPath();
  c.moveTo(0, size * 0.465);
  c.lineTo(size * 0.135, size * 0.49);
  c.lineTo(0, size * 0.515);
  c.closePath();
  c.fill();
}

function drawMittenBulb(
  c: CanvasRenderingContext2D,
  size: number,
  color: string,
  blur: number,
  scale: number,
): void {
  drawHangString(c, size, 0.11);
  c.shadowColor = color;
  c.shadowBlur = blur * scale;
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(-size * 0.28, size * 0.25, size * 0.46, size * 0.75, [
    size * 0.08,
    size * 0.08,
    size * 0.23,
    size * 0.23,
  ]);
  c.fill();

  c.save();
  c.translate(size * 0.19, size * 0.55);
  c.rotate(0.55);
  c.beginPath();
  c.roundRect(-size * 0.08, -size * 0.15, size * 0.16, size * 0.29, size * 0.08);
  c.fill();
  c.restore();
  c.shadowBlur = 0;

  c.fillStyle = "#f7f9fc";
  c.beginPath();
  c.roundRect(-size * 0.31, size * 0.11, size * 0.52, size * 0.19, size * 0.08);
  c.fill();
  c.fillStyle = "rgba(255,250,240,0.65)";
  c.beginPath();
  c.arc(-size * 0.05, size * 0.63, Math.max(1.2, size * 0.06), 0, Math.PI * 2);
  c.fill();
}

function drawFlagBulb(
  c: CanvasRenderingContext2D,
  size: number,
  color: string,
  blur: number,
  scale: number,
): void {
  c.shadowColor = color;
  c.shadowBlur = blur * 0.65 * scale;
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(-size * 0.38, 0);
  c.lineTo(size * 0.38, 0);
  c.lineTo(0, size * 0.96);
  c.closePath();
  c.fill();
  c.shadowBlur = 0;
  c.strokeStyle = "#ffffff55";
  c.lineWidth = Math.max(0.8, size * 0.05);
  c.beginPath();
  c.moveTo(-size * 0.28, size * 0.09);
  c.lineTo(size * 0.28, size * 0.09);
  c.stroke();
}

const BULB_DRAWERS: Record<string, BulbDrawer> = {
  classic: drawClassicBulb,
  round: drawRoundBulb,
  star: drawStarBulb,
  icicle: drawIcicleBulb,
  snowflake: drawSnowflakeBulb,
  lantern: drawLanternBulb,
  stocking: drawStockingBulb,
  candycane: drawCandycaneBulb,
  candy: drawCandyBulb,
  tree: drawTreeBulb,
  gingerbread: drawGingerbreadBulb,
  gift: drawGiftBulb,
  bell: drawBellBulb,
  snowman: drawSnowmanBulb,
  mitten: drawMittenBulb,
  flag: drawFlagBulb,
};

export function bulbSprite(
  cache: RenderCache,
  size: number,
  color: string,
  glow: number,
  shape = "classic",
): Sprite {
  const key = [shape, Math.round(size * 2) / 2, color, Math.round(glow)].join("|");
  const existing = cache.bulbs.get(key);
  if (existing) return existing;

  const blur = (size * glow) / 160;
  const pad = Math.ceil(1.6 * blur + 3);
  const w = Math.ceil(size * 1.2 + 2 * pad);
  const h = Math.ceil(size * 1.25 + 2 * pad + 2);
  const scale = Math.min(1, 256 / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(w * scale));
  canvas.height = Math.max(1, Math.ceil(h * scale));
  const c = canvas.getContext("2d");

  if (c) {
    c.scale(scale, scale);
    c.translate(w / 2, pad + 1);
    const drawer = BULB_DRAWERS[shape] ?? drawClassicBulb;
    drawer(c, size, color, blur, scale);
  }

  const sprite: Sprite = {
    canvas,
    x: -w / 2,
    y: -pad - 1,
    w: canvas.width / scale,
    h: canvas.height / scale,
  };
  if (cache.bulbs.size >= 128) {
    const firstKey = cache.bulbs.keys().next().value;
    if (firstKey !== undefined) cache.bulbs.delete(firstKey);
  }

  cache.bulbs.set(key, sprite);
  return sprite;
}

function renderImageBulb(
  frameImg: CanvasImageSource,
  color: string,
  glow: number,
  {
    iw,
    ih,
    blur,
    pad,
    w,
    h,
    scale,
  }: {
    iw: number;
    ih: number;
    blur: number;
    pad: number;
    w: number;
    h: number;
    scale: number;
  },
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(w * scale));
  canvas.height = Math.max(1, Math.ceil(h * scale));
  const c = canvas.getContext("2d");

  const tint = document.createElement("canvas");
  tint.width = Math.max(1, Math.ceil(iw * scale));
  tint.height = Math.max(1, Math.ceil(ih * scale));
  const tc = tint.getContext("2d");

  if (tc && c) {
    tc.scale(scale, scale);
    tc.drawImage(frameImg, 0, 0, iw, ih);
    if (glow > 0) {
      tc.globalCompositeOperation = "source-atop";
      tc.globalAlpha = Math.min(0.6, 0.16 + (glow / 200) * 0.44);
      tc.fillStyle = color;
      tc.fillRect(0, 0, iw, ih);
    }

    c.scale(scale, scale);
    if (glow > 0) {
      c.save();
      c.shadowColor = color;
      c.shadowBlur = blur * scale;
      c.drawImage(tint, 0, 0, tint.width, tint.height, pad, pad, iw, ih);
      c.restore();

      const cx = pad + iw / 2;
      const cy = pad + ih / 2;
      const rad = Math.max(iw, ih) * 0.52 + blur * 0.65;
      c.save();
      c.globalCompositeOperation = "screen";
      c.globalAlpha = Math.min(0.68, (glow / 100) * 0.55);
      const grad = c.createRadialGradient(cx, cy, 0, cx, cy, rad);
      grad.addColorStop(0, color);
      grad.addColorStop(0.55, `${color}66`);
      grad.addColorStop(1, `${color}00`);
      c.fillStyle = grad;
      c.beginPath();
      c.arc(cx, cy, rad, 0, Math.PI * 2);
      c.fill();
      c.restore();
    } else {
      c.drawImage(tint, 0, 0, tint.width, tint.height, pad, pad, iw, ih);
    }
  }

  return canvas;
}

export function imageBulbSprite(
  cache: RenderCache,
  image: LoadedImage,
  size: number,
  color: string,
  glow: number,
  seconds: number,
): ImageSprite {
  const { img: frameImg, idx: frameIdx } = resolveImageFrame(image, seconds);
  const key = [
    image.src || image._id || "",
    frameIdx,
    Math.round(size * 2) / 2,
    color,
    Math.round(glow),
  ].join("|");
  const existing = cache.imgBulbs.get(key);
  if (existing && existing.image === frameImg) return existing;

  const dims = frameImg as {
    naturalWidth?: number;
    naturalHeight?: number;
    width?: number;
    height?: number;
  };
  const natW = dims.naturalWidth || dims.width || 1;
  const natH = dims.naturalHeight || dims.height || 1;
  const iw = (size * natW) / natH;
  const ih = size;
  const blur = (size * glow) / 160;
  const pad = Math.ceil(1.6 * blur + 2);
  const w = Math.ceil(iw + 2 * pad);
  const h = Math.ceil(ih + 2 * pad);
  const scale = Math.min(1, 320 / Math.max(w, h));

  const canvas = renderImageBulb(frameImg, color, glow, { iw, ih, blur, pad, w, h, scale });

  const sprite: ImageSprite = {
    canvas,
    image: frameImg,
    x: -iw / 2 - pad,
    y: -pad,
    w: canvas.width / scale,
    h: canvas.height / scale,
  };
  if (cache.imgBulbs.size >= 120) {
    const firstKey = cache.imgBulbs.keys().next().value;
    if (firstKey !== undefined) cache.imgBulbs.delete(firstKey);
  }

  cache.imgBulbs.set(key, sprite);
  return sprite;
}

export function drawLight(
  rc: RenderContext,
  x: number,
  y: number,
  size: number,
  color: string,
  angle: number,
  image: LoadedImage | null,
  glow: number,
  shape = "classic",
): void {
  const { ctx, cache, seconds, sceneLights } = rc;
  if (!image && ctx.globalAlpha > 0.12) {
    sceneLights.push({
      x,
      y,
      rgb: hexToRgb(color, [255, 220, 140]),
      a: ctx.globalAlpha,
      rad: Math.max(38, size * 2.6 + (glow || 0) * 0.22),
    });
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const sprite = image
    ? imageBulbSprite(cache, image, size, color, glow, seconds)
    : bulbSprite(cache, size, color, glow, shape);
  ctx.drawImage(sprite.canvas, sprite.x, sprite.y, sprite.w, sprite.h);
  ctx.restore();
}
