import type { Box } from "../../shared/scene/scene.js";
import type { CutoutMask } from "../../shared/widget/cutouts.js";
import type { AtmosphereLayer, Point2D } from "../../shared/widget/schema.js";
import { drawCutoutMask } from "../cutout-mask.js";
import { type RenderContext, SOFT_MASK_PIXELS } from "../render-cache.js";
import { clipScale, isFrameClip } from "./area.js";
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

function fillsCanvas({ ctx, width, height }: RenderContext, transform: DOMMatrixReadOnly): boolean {
  if (ctx.globalAlpha !== 1) return false;

  const scale = clipScale(ctx, transform);

  return (
    !!scale &&
    !transform.e &&
    !transform.f &&
    width * scale === ctx.canvas.width &&
    height * scale === ctx.canvas.height
  );
}

function drawSoftLayer(
  rc: RenderContext,
  layer: AtmosphereLayer,
  count: number,
  transform: DOMMatrixReadOnly,
  cutouts: CutoutMask[],
  bounds: Box,
) {
  drawAtmosphere(rc, layer, count);

  const { cache, width: innerWidth, height: innerHeight, ctx } = rc;
  const [x0, y0, width, height] = bounds;
  const { a, b, c, d } = transform;
  const scale = Math.min(
    Math.hypot(a, b) || 1,
    Math.hypot(c, d) || 1,
    Math.sqrt(SOFT_MASK_PIXELS / (width * height)),
  );
  const size = {
    width: Math.max(1, Math.ceil(width * scale)),
    height: Math.max(1, Math.ceil(height * scale)),
  };

  const masks = cutouts.map(({ points, softness }) => ({
    softness,
    points: points.map(([x, y]): Point2D => [x * innerWidth - x0, y * innerHeight - y0]),
  }));

  ctx.globalCompositeOperation = "destination-out";
  drawCutoutMask(ctx, cache, masks, size, { width, height }, bounds);
}

export function drawMaskedAtmosphere(
  rc: RenderContext,
  layer: AtmosphereLayer,
  count: number,
  bounds: Box,
) {
  const { ctx, cache } = rc;
  let canErase = rc.canErase;
  const soft: CutoutMask[] = [];

  for (const cut of layer.cutouts ?? []) {
    if (!cut.softness) {
      exclude(rc, cut, bounds);
      canErase = false;
    } else if (cut.softness < 100) soft.push(cut);
  }

  if (!soft.length) return drawAtmosphere(rc, layer, count);

  const transform = ctx.getTransform();

  // Applying a partial clip per stroke changes antialiased edges.
  if (canErase && isFrameClip(layer.clipPath) && fillsCanvas(rc, transform)) {
    return drawSoftLayer(rc, layer, count, transform, soft, bounds);
  }

  cache.particleBuffer ??= document.createElement("canvas");
  const buffer = cache.particleBuffer;
  if (buffer.width !== ctx.canvas.width) buffer.width = ctx.canvas.width;
  if (buffer.height !== ctx.canvas.height) buffer.height = ctx.canvas.height;
  const brush = buffer.getContext("2d");
  if (!brush) return drawAtmosphere(rc, layer, count);

  brush.clearRect(0, 0, buffer.width, buffer.height);
  brush.save();
  brush.setTransform(transform);
  drawSoftLayer({ ...rc, ctx: brush }, layer, count, transform, soft, bounds);
  brush.restore();

  ctx.resetTransform();
  ctx.drawImage(buffer, 0, 0);
}
