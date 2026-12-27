import { emojiGlyph } from "../../shared/index.js";
import { createCanvas, strokeSnowflake } from "../canvas.js";
import { BULB_DRAWERS } from "../lights/bulb-shapes.js";
import { hexToRgb, mixRgb, rgba } from "../math.js";
import { lruGet, lruSet, type RenderCache, type Rgb, type Sprite } from "../render-cache.js";
import { spriteKey } from "../sprite-key.js";

type FlakeDrawer = (
  c: CanvasRenderingContext2D,
  size: number,
  r: number,
  color: string,
  glow: number,
  blur: number,
) => void;

function drawSnowflakeFlake(c: CanvasRenderingContext2D, size: number, r: number): void {
  c.lineWidth = Math.max(1, size * 0.085);
  c.lineCap = "round";
  strokeSnowflake(c, r, 0, 0.56, 0.72);

  c.shadowBlur = 0;
  c.beginPath();
  c.arc(0, 0, Math.max(0.9, size * 0.09), 0, Math.PI * 2);
  c.fill();
}

function drawCrystalFlake(c: CanvasRenderingContext2D, size: number, r: number): void {
  c.lineWidth = Math.max(1, size * 0.09);
  c.lineCap = "round";
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3;
    c.beginPath();
    c.moveTo(-Math.cos(a) * r, -Math.sin(a) * r);
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    c.stroke();
  }

  c.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const px = Math.cos(a) * r * 0.36;
    const py = Math.sin(a) * r * 0.36;
    if (i) c.lineTo(px, py);
    else c.moveTo(px, py);
  }

  c.closePath();
  c.fill();
}

function drawStarPolygon(
  c: CanvasRenderingContext2D,
  r: number,
  points: number,
  innerRatio: number,
): void {
  const rIn = r * innerRatio;
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const rad = i % 2 ? rIn : r;
    if (i) c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else c.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }

  c.closePath();
  c.fill();
}

function drawHeartFlake(c: CanvasRenderingContext2D, _size: number, r: number): void {
  const s = r * 0.92;
  c.beginPath();
  c.moveTo(0, s * 0.85);
  c.bezierCurveTo(-s * 1.15, s * 0.15, -s * 1.1, -s * 0.95, 0, -s * 0.32);
  c.bezierCurveTo(s * 1.1, -s * 0.95, s * 1.15, s * 0.15, 0, s * 0.85);
  c.closePath();
  c.fill();
}

function drawRainFlake(c: CanvasRenderingContext2D, _size: number, r: number, color: string): void {
  const rgb = hexToRgb(color, [185, 224, 255]);
  const g = c.createLinearGradient(0, -r * 1.1, 0, r * 1.1);
  g.addColorStop(0, rgba(rgb, 0));
  g.addColorStop(0.55, rgba(rgb, 0.75));
  g.addColorStop(1, "rgba(255,255,255,0.95)");
  c.fillStyle = g;

  const rw = Math.max(0.9, r * 0.19);
  c.beginPath();
  c.moveTo(0, -r * 1.1);
  c.quadraticCurveTo(rw, r * 0.55, 0, r * 1.1);
  c.quadraticCurveTo(-rw, r * 0.55, 0, -r * 1.1);
  c.closePath();
  c.fill();
}

function drawConfettiFlake(c: CanvasRenderingContext2D, _size: number, r: number): void {
  const cw = r * 1.35;
  const ch = r * 0.68;
  c.beginPath();
  c.roundRect(-cw * 0.5, -ch * 0.5, cw, ch, Math.max(0.6, r * 0.14));
  c.fill();
  c.shadowBlur = 0;
  c.fillStyle = "rgba(255,255,255,0.28)";
  c.fillRect(-cw * 0.45, -ch * 0.45, cw * 0.9, ch * 0.32);
}

function drawPetalFlake(
  c: CanvasRenderingContext2D,
  _size: number,
  r: number,
  color: string,
): void {
  const rgb = hexToRgb(color, [255, 182, 198]);
  const g = c.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, mixRgb(rgb, [255, 255, 255], 0.42));
  g.addColorStop(1, color);
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(0, r * 0.92);
  c.bezierCurveTo(-r * 0.85, r * 0.35, -r * 0.72, -r * 0.85, -r * 0.14, -r * 0.9);
  c.quadraticCurveTo(0, -r * 0.55, r * 0.14, -r * 0.9);
  c.bezierCurveTo(r * 0.72, -r * 0.85, r * 0.85, r * 0.35, 0, r * 0.92);
  c.closePath();
  c.fill();
}

function drawLeafFlake(c: CanvasRenderingContext2D, size: number, r: number): void {
  c.beginPath();
  c.moveTo(0, -r * 0.95);
  c.bezierCurveTo(r * 0.75, -r * 0.35, r * 0.7, r * 0.55, 0, r * 0.95);
  c.bezierCurveTo(-r * 0.7, r * 0.55, -r * 0.75, -r * 0.35, 0, -r * 0.95);
  c.closePath();
  c.fill();
  c.shadowBlur = 0;
  c.strokeStyle = "rgba(255,255,255,0.38)";
  c.lineWidth = Math.max(0.8, size * 0.055);
  c.beginPath();
  c.moveTo(0, -r * 0.72);
  c.lineTo(0, r * 0.85);
  c.stroke();
}

function drawRadialGlow(
  c: CanvasRenderingContext2D,
  r0: number,
  r1: number,
  stops: readonly [number, string][],
  ellipse?: [number, number],
): void {
  c.shadowBlur = 0;
  const g = c.createRadialGradient(0, 0, r0, 0, 0, r1);
  for (const [offset, stopColor] of stops) g.addColorStop(offset, stopColor);
  c.fillStyle = g;

  c.beginPath();
  if (ellipse) c.ellipse(0, 0, r1, r1 * ellipse[0], ellipse[1], 0, Math.PI * 2);
  else c.arc(0, 0, r1, 0, Math.PI * 2);
  c.fill();
}

function drawBubbleFlake(
  c: CanvasRenderingContext2D,
  size: number,
  r: number,
  color: string,
): void {
  c.shadowBlur = 0;
  const rgb = hexToRgb(color, [190, 232, 255]);
  const g = c.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
  g.addColorStop(0, "rgba(255,255,255,0.32)");
  g.addColorStop(0.65, rgba(rgb, 0.16));
  g.addColorStop(1, rgba(rgb, 0.78));
  c.fillStyle = g;

  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fill();

  c.strokeStyle = "rgba(255,255,255,0.65)";
  c.lineWidth = Math.max(0.7, size * 0.055);
  c.stroke();

  c.fillStyle = "rgba(255,255,255,0.85)";
  c.beginPath();
  c.ellipse(-r * 0.32, -r * 0.32, r * 0.22, r * 0.12, -0.7, 0, Math.PI * 2);
  c.fill();
}

function glowStops(
  rgb: Rgb,
  inner: string,
  midOffset: number,
  midAlpha: number,
): readonly [number, string][] {
  return [
    [0, inner],
    [midOffset, rgba(rgb, midAlpha)],
    [1, rgba(rgb, 0)],
  ];
}

function drawEmberFlake(
  c: CanvasRenderingContext2D,
  _size: number,
  r: number,
  color: string,
  _glow: number,
  blur: number,
): void {
  const rgb = hexToRgb(color, [255, 145, 50]);
  drawRadialGlow(c, r * 0.08, r + blur * 0.9, glowStops(rgb, "rgba(255,252,225,1)", 0.35, 0.92));
}

function drawDustFlake(
  c: CanvasRenderingContext2D,
  _size: number,
  r: number,
  color: string,
  _glow: number,
  blur: number,
): void {
  const rgb = hexToRgb(color, [255, 240, 206]);
  const rr = r * 0.78 + blur * 0.65;

  drawRadialGlow(
    c,
    rr * 0.05,
    rr,
    glowStops(rgb, "rgba(255,255,255,0.92)", 0.35, 0.55),
    [0.82, 0.4],
  );
}

function drawDotFlake(
  c: CanvasRenderingContext2D,
  _size: number,
  r: number,
  color: string,
  glow: number,
  blur: number,
): void {
  if (glow > 10) {
    const rgb = hexToRgb(color, [255, 255, 255]);
    drawRadialGlow(c, r * 0.12, r + blur * 0.75, glowStops(rgb, rgba(rgb, 1), 0.55, 0.82));
    return;
  }

  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fill();
}

export const FLAKE_DRAWERS: Record<string, FlakeDrawer> = {
  snowflake: drawSnowflakeFlake,
  crystal: drawCrystalFlake,
  star: (c, _s, r) => drawStarPolygon(c, r, 5, 0.42),
  sparkle: (c, _s, r) => drawStarPolygon(c, r, 4, 0.24),
  heart: drawHeartFlake,
  rain: drawRainFlake,
  confetti: drawConfettiFlake,
  petal: drawPetalFlake,
  leaf: drawLeafFlake,
  bubble: drawBubbleFlake,
  ember: drawEmberFlake,
  dust: drawDustFlake,
  dot: drawDotFlake,
};

export function flakeSprite(
  cache: RenderCache,
  size: number,
  color: string,
  glow: number,
  shape = "dot",
): Sprite {
  const key = spriteKey(shape, size, color, glow);
  const existing = lruGet(cache.flakes, key);
  if (existing) return existing;

  const blur = (size * glow) / 140;
  const pad = Math.ceil(1.6 * blur + 2);
  const dim = Math.ceil(size * 1.2 + 2 * pad);
  const scale = Math.min(1, 128 / Math.max(1, dim));

  const surface = createCanvas(Math.ceil(dim * scale), Math.ceil(dim * scale));
  const canvas = surface?.canvas ?? document.createElement("canvas");
  const c = surface?.ctx;

  if (c) {
    c.scale(scale, scale);
    c.translate(dim / 2, dim / 2);
    const r = size * 0.48;
    c.shadowColor = color;
    c.shadowBlur = blur * scale;
    c.fillStyle = color;
    c.strokeStyle = color;

    const glyph = emojiGlyph(shape);
    if (glyph) {
      c.font = `${Math.round(size * 0.92)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(glyph, 0, size * 0.04);
    } else if (FLAKE_DRAWERS[shape]) {
      FLAKE_DRAWERS[shape](c, size, r, color, glow, blur);
    } else if (BULB_DRAWERS[shape]) {
      c.translate(0, -size * 0.55);
      BULB_DRAWERS[shape](c, size, color, blur, scale);
    } else {
      drawDotFlake(c, size, r, color, glow, blur);
    }
  }

  const sprite: Sprite = {
    canvas,
    x: -dim / 2,
    y: -dim / 2,
    w: canvas.width / scale,
    h: canvas.height / scale,
  };
  lruSet(cache.flakes, key, sprite, 512);
  return sprite;
}
