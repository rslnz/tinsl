import {
  type AtmosphereLayer,
  type DecorEffect,
  type EffectParams,
  isDecorTrack,
  isTinselEffect,
  type OrnamentType,
  type WidgetConfig,
} from "../shared/index.js";
import { hasNeonMotion } from "../shared/widget/neon.js";
import { atmosphereArea } from "./atmosphere/area.js";
import { drawMaskedAtmosphere } from "./atmosphere/cutouts.js";
import { hasFogMotion } from "./atmosphere/fog.js";
import { drawTinselReflections } from "./decor/tinsel.js";
import { drawTrack } from "./draw-track.js";
import type { ImageMap } from "./images/animated-image.js";
import { pixelLayerFrame, resolvePads } from "./layer-frame.js";
import { beginRasterFrame, type RenderCache, type RenderContext } from "./render-cache.js";

function drawAtmosphereLayer(
  rc: RenderContext,
  layer: AtmosphereLayer,
  left: number,
  top: number,
  width: number,
  height: number,
  visibleAtmospheres: number,
): void {
  const { ctx } = rc;
  ctx.save();
  ctx.translate(left, top);
  ctx.beginPath();

  if (layer.clipPath?.length) {
    for (const [x, y] of layer.clipPath) ctx.lineTo(x * width, y * height);

    ctx.closePath();
  } else ctx.rect(0, 0, width, height);

  ctx.clip();
  const area = atmosphereArea(layer, left, top, width, height, rc.width, rc.height);
  ctx.translate(area.x, area.y);
  drawMaskedAtmosphere(
    { ...rc, width: area.width, height: area.height },
    area.layer,
    visibleAtmospheres,
    [-left - area.x, -top - area.y, rc.width, rc.height],
  );
  ctx.restore();
}

function drawLayers(rc: RenderContext, widget: WidgetConfig, playbackScale?: number): void {
  const { layers, pads } = widget;
  const [top, right, bottom, left] = resolvePads(pads, rc.width, rc.height);
  const fluid = {
    width: Math.max(1, rc.width - left - right),
    height: Math.max(1, rc.height - top - bottom),
    scale: 1,
  };
  const visibleAtmospheres = layers.filter(
    (layer) => !isDecorTrack(layer) && layer.visible !== false,
  ).length;

  for (const layer of layers) {
    if (layer.visible === false) continue;

    const decor = isDecorTrack(layer);
    if (!decor) {
      drawTinselReflections(rc);
      rc.tinselReflections.length = 0;
      rc.sceneLights.length = 0;
    }

    const { width, height, scale } =
      playbackScale && layer.pixelFrame
        ? pixelLayerFrame(layer.pixelFrame, widget, playbackScale)
        : fluid;
    let local = rc;
    if (scale !== 1) {
      rc.ctx.save();
      rc.ctx.scale(scale, scale);
      local = { ...rc, width: rc.width / scale, height: rc.height / scale, layerScale: scale };
    }

    if (decor) drawTrack(local, layer, left, top, width, height);
    else drawAtmosphereLayer(local, layer, left, top, width, height, visibleAtmospheres);

    if (scale !== 1) rc.ctx.restore();
    rc.canErase = false;
  }
}

export function drawWidget(
  ctx: CanvasRenderingContext2D,
  widget: WidgetConfig,
  width: number,
  height: number,
  time: number,
  images: ImageMap,
  cache: RenderCache,
  target: "empty" | "preserve" = "preserve",
  playbackScale?: number,
): void {
  beginRasterFrame(cache);
  cache.effects.begin(widget, ctx.canvas);

  const rc: RenderContext = {
    ctx,
    canErase: target === "empty",
    layerScale: 1,
    width,
    height,
    seconds: Number.isFinite(time) ? Math.max(0, time) : 0,
    images,
    cache,
    sceneLights: [],
    tinselReflections: [],
  };

  drawLayers(rc, widget, playbackScale);
  drawTinselReflections(rc);
}

function hasAnimatedAsset(assets: readonly string[] | undefined, images: ImageMap): boolean {
  return Array.isArray(assets) && assets.some((id) => Boolean(images[id]?._gif));
}

function paramsAnimated(type: OrnamentType, params: EffectParams, images: ImageMap): boolean {
  if (isTinselEffect({ type, kind: params.kind }) && (params.sparkle ?? 40) > 0) return true;
  if (type === "icicles" && (params.sparkle ?? 30) > 0) return true;
  if (params.blinkMode && params.blinkMode !== "off") return true;
  return hasAnimatedAsset(params.assets, images);
}

function hasLightingMotion(effect: DecorEffect): boolean {
  const light = effect.lighting;
  if (!light) return false;
  const moving = (value: typeof light) =>
    value.motion !== "off" && value.intensity > 0 && value.depth > 0 && value.speed > 0;
  return (
    moving(light) ||
    Object.values(effect.segmentOverrides ?? {}).some(
      (section) =>
        section.visible !== false && section.lighting && moving({ ...light, ...section.lighting }),
    )
  );
}

function isEffectAnimated(eff: DecorEffect, images: ImageMap, point: boolean): boolean {
  if (eff.visible === false) return false;
  switch (eff.type) {
    case "textures":
      return false;
    case "neon":
      return hasNeonMotion(eff, point);
    case "lighting":
      return hasLightingMotion(eff);
  }

  const type = eff.type;
  if (paramsAnimated(type, eff, images)) return true;
  return Object.values(eff.segmentOverrides ?? {}).some(
    (ov) => ov.visible !== false && paramsAnimated(type, { ...eff, ...ov }, images),
  );
}

export function isWidgetAnimated(widget: WidgetConfig, images: ImageMap = {}): boolean {
  return widget.layers.some(
    (layer) =>
      layer.visible !== false &&
      (isDecorTrack(layer)
        ? layer.effects.some((effect) =>
            isEffectAnimated(effect, images, layer.points?.length === 1),
          )
        : atmosphereAnimated(layer)),
  );
}

function atmosphereAnimated(layer: AtmosphereLayer) {
  return (layer.particlesEnabled !== false && layer.density > 0) || hasFogMotion(layer);
}
