import type { EffectParams, Point2D } from "../../shared/index.js";
import { sampleCurve, strokeCurve } from "../canvas.js";
import { noise, num, shadeHex } from "../math.js";

function strokeStrand(
  ctx: CanvasRenderingContext2D,
  pts: ReturnType<typeof sampleCurve>,
  color: string,
  width: number,
  offset: (distance: number) => number,
): void {
  ctx.beginPath();
  let first = true;

  for (const [x, y, nx, ny, d] of pts) {
    const off = offset(d);
    if (first) ctx.moveTo(x + nx * off, y + ny * off);
    else ctx.lineTo(x + nx * off, y + ny * off);
    first = false;
  }

  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function drawDoubleWire(
  ctx: CanvasRenderingContext2D,
  pts: ReturnType<typeof sampleCurve>,
  col: string,
  seed: number,
): void {
  const ph = noise(67, seed) * Math.PI * 2;
  const sep = 1.8 + noise(73, seed) * 1.1;

  for (const sgn of [-1, 1] as const) {
    strokeStrand(
      ctx,
      pts,
      sgn < 0 ? shadeHex(col, -16) : shadeHex(col, 14),
      1.6,
      (d) => sgn * sep + Math.sin(d * 0.045 + ph + (sgn > 0 ? 1.2 : 0)) * 0.55,
    );
  }
}

function drawBraidWire(
  ctx: CanvasRenderingContext2D,
  pts: ReturnType<typeof sampleCurve>,
  col: string,
  seed: number,
): void {
  const ph0 = noise(71, seed) * Math.PI * 2;
  const pitch = 0.16 + noise(79, seed) * 0.12;
  const amp = 2.3 + noise(83, seed) * 0.9;

  const strands: ReadonlyArray<readonly [number, string, number]> = [
    [ph0, shadeHex(col, -20), 1.7],
    [ph0 + (Math.PI * 2) / 3, col, 1.8],
    [ph0 + (Math.PI * 4) / 3, shadeHex(col, 24), 1.6],
  ];

  for (const [ph, sCol, sW] of strands) {
    strokeStrand(ctx, pts, sCol, sW, (d) => Math.sin(d * pitch + ph) * amp);
  }
}

export function drawWire(
  ctx: CanvasRenderingContext2D,
  curve: readonly Point2D[],
  layer: EffectParams,
  seed = 0,
): void {
  const style = layer.wireStyle || "single";
  if (style === "none") return;

  const wAlpha = num(layer.wireOpacity, 100, 0, 100) / 100;
  if (wAlpha <= 0.01) return;

  const col = layer.wireColor || "#314339";
  const pts = style === "double" || style === "braid" ? sampleCurve(curve, 3) : [];

  ctx.save();
  ctx.globalAlpha = wAlpha;

  if (style === "double" && pts.length >= 2) drawDoubleWire(ctx, pts, col, seed);
  else if (style === "braid" && pts.length >= 2) drawBraidWire(ctx, pts, col, seed);
  else strokeCurve(ctx, curve, col, 2.5);

  ctx.restore();
}
