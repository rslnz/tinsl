import type { Box } from "../../shared/scene/scene.js";
import type { CutoutMask } from "../../shared/widget/cutouts.js";
import type { AtmosphereLayer, Point2D } from "../../shared/widget/schema.js";
import { cachedCutoutMask, MAX_RASTER_PIXELS } from "../cutout-mask.js";
import type { RenderContext } from "../math.js";
import { drawAtmosphere } from "./renderer.js";

function exclude({ ctx, width, height }: RenderContext, cutout: CutoutMask, bounds: Box) {
  // Separate clips keep overlapping holes empty.
  ctx.beginPath();
  ctx.rect(...bounds);
  for (const [i, [x, y]] of cutout.points.entries()) {
    if (i === 0) ctx.moveTo(x * width, y * height);
    else ctx.lineTo(x * width, y * height);
  }

  ctx.closePath();
  ctx.clip("evenodd");
}

function softMask(
  { cache, width: innerWidth, height: innerHeight, ctx }: RenderContext,
  cutouts: CutoutMask[],
  bounds: Box,
) {
  const [x0, y0, width, height] = bounds;
  const { a, b, c, d } = ctx.getTransform();
  const scale = Math.min(
    Math.hypot(a, b) || 1,
    Math.hypot(c, d) || 1,
    Math.sqrt(MAX_RASTER_PIXELS / (width * height)),
  );
  const size = {
    width: Math.max(1, Math.ceil(width * scale)),
    height: Math.max(1, Math.ceil(height * scale)),
  };
  const key = JSON.stringify(["particles", bounds, innerWidth, innerHeight, size, cutouts]);
  const masks = () =>
    cutouts.map(({ points, softness }) => ({
      softness,
      points: points.map(([x, y]): Point2D => [x * innerWidth - x0, y * innerHeight - y0]),
    }));
  return cachedCutoutMask(cache, key, masks, size, { width, height });
}

export function drawMaskedAtmosphere(
  rc: RenderContext,
  layer: AtmosphereLayer,
  count: number,
  bounds: Box,
) {
  const { ctx, cache } = rc;
  const soft: CutoutMask[] = [];
  for (const cut of layer.cutouts ?? []) {
    if (!cut.softness) exclude(rc, cut, bounds);
    else if (cut.softness < 100) soft.push(cut);
  }

  if (!soft.length) return drawAtmosphere(rc, layer, count);

  // Erase only this layer, including glow, wind and haze. The simulation keeps running.
  cache.particleBuffer ??= document.createElement("canvas");
  const buffer = cache.particleBuffer;
  if (buffer.width !== ctx.canvas.width) buffer.width = ctx.canvas.width;
  if (buffer.height !== ctx.canvas.height) buffer.height = ctx.canvas.height;
  const brush = buffer.getContext("2d");
  const mask = softMask(rc, soft, bounds);
  if (!brush || !mask) return drawAtmosphere(rc, layer, count);

  brush.clearRect(0, 0, buffer.width, buffer.height);
  brush.save();
  brush.setTransform(ctx.getTransform());
  drawAtmosphere({ ...rc, ctx: brush }, layer, count);
  brush.globalCompositeOperation = "destination-out";
  brush.drawImage(mask, ...bounds);
  brush.restore();
  ctx.resetTransform();
  ctx.drawImage(buffer, 0, 0);
}
