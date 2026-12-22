import {
  type AtmosphereLayer,
  type CanvasLayer,
  type DecorEffect,
  type EffectParams,
  isDecorTrack,
  type WidgetConfig,
} from "../shared/index.js";
import {
  DYNAMIC_DEFAULTS,
  FOG_DEFAULTS,
  fogOn,
  windChances,
  windSettings,
} from "../shared/widget/atmosphere-presets.js";
import { atmosphereArea } from "./atmosphere/area.js";
import { drawMaskedAtmosphere } from "./atmosphere/cutouts.js";
import { drawTinselReflections } from "./decor/tinsel.js";
import { drawContourLights, drawModifiers } from "./draw-track.js";
import type { ImageMap } from "./images/animated-image.js";
import { createRenderCache, num, type RenderCache, type RenderContext } from "./math.js";

const DEFAULT_CACHE = createRenderCache();

export function resolvePads(
  pads: readonly number[] | undefined,
  width: number,
  height: number,
): [number, number, number, number] {
  let pt = 0;
  let pr = 0;
  let pb = 0;
  let pl = 0;

  if (Array.isArray(pads) && pads.length === 4) {
    pt = num(pads[0], 0, 0, height);
    pr = num(pads[1], 0, 0, width);
    pb = num(pads[2], 0, 0, height);
    pl = num(pads[3], 0, 0, width);
  }

  if (pl + pr > width - 1) {
    const s = Math.max(0, width - 1) / (pl + pr);
    pl *= s;
    pr *= s;
  }

  if (pt + pb > height - 1) {
    const s = Math.max(0, height - 1) / (pt + pb);
    pt *= s;
    pb *= s;
  }

  return [pt, pr, pb, pl];
}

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

function drawLayers(
  rc: RenderContext,
  layers: readonly CanvasLayer[],
  pl: number,
  pt: number,
  iw: number,
  ih: number,
): void {
  const visibleAtmospheres = layers.filter(
    (layer) => !isDecorTrack(layer) && layer.visible !== false,
  ).length;

  for (const layer of layers) {
    if (layer.visible === false) continue;

    if (!isDecorTrack(layer)) {
      drawTinselReflections(rc);
      rc.tinselReflections.length = 0;
      rc.sceneLights.length = 0;
      drawAtmosphereLayer(rc, layer, pl, pt, iw, ih, visibleAtmospheres);
    } else if (
      layer.editableContour &&
      layer.kind === "path" &&
      layer.effects.length === 1 &&
      layer.effects[0]?.type === "garland" &&
      layer.effects[0].kind !== "tinsel"
    ) {
      drawContourLights(rc, layer, pl, pt, iw, ih);
    } else {
      drawModifiers(rc, layer, pl, pt, iw, ih);
    }
  }
}

export function drawWidget(
  ctx: CanvasRenderingContext2D,
  widget: WidgetConfig,
  width: number,
  height: number,
  time = 0,
  images: ImageMap = {},
  cache: RenderCache = DEFAULT_CACHE,
): void {
  cache.effects.begin(widget, ctx.canvas);

  const rc: RenderContext = {
    ctx,
    width,
    height,
    seconds: Number.isFinite(time) ? Math.max(0, time) : 0,
    images,
    cache,
    sceneLights: [],
    tinselReflections: [],
  };

  const [pt, pr, pb, pl] = resolvePads(widget.pads, rc.width, rc.height);
  const iw = Math.max(1, rc.width - pl - pr);
  const ih = Math.max(1, rc.height - pt - pb);

  drawLayers(rc, widget.layers, pl, pt, iw, ih);
  drawTinselReflections(rc);
}

function hasAnimatedAsset(assets: readonly string[] | undefined, images: ImageMap): boolean {
  return Array.isArray(assets) && assets.some((id) => Boolean(images[id]?._gif));
}

function hasAnimatedOverride(
  eff: DecorEffect,
  overrides: Record<string, EffectParams> | undefined,
  images: ImageMap,
): boolean {
  if (!overrides) return false;

  return Object.values(overrides).some((ov) => {
    if (ov.visible === false) return false;

    const kind = ov.kind ?? eff.kind;
    const isTinsel = eff.type === "tinsel" || kind === "tinsel";
    if (isTinsel && (ov.sparkle ?? eff.sparkle ?? 40) > 0) return true;
    if (eff.type === "icicles" && (ov.sparkle ?? eff.sparkle ?? 30) > 0) return true;
    if (ov.blinkMode && ov.blinkMode !== "off") return true;

    return hasAnimatedAsset(ov.assets, images);
  });
}

function hasNeonMotion(eff: DecorEffect, point: boolean) {
  const base = eff.neon;
  if (!base) return false;
  if (neonAnimated(base, point)) return true;
  return (
    !point &&
    Object.values(eff.segmentOverrides ?? {}).some(
      (p) => p.visible !== false && p.neon && neonAnimated({ ...base, ...p.neon }, false),
    )
  );
}

function neonAnimated(value: NonNullable<DecorEffect["neon"]>, point: boolean) {
  if (point && (value.motion === "segment" || (value.motion === "flow" && !value.depth)))
    return false;

  if (value.motion === "off") return false;
  const movingColors =
    value.motion === "flow" && value.colorMode !== "single" && value.colors.length > 1;
  if (value.motion !== "segment" && !movingColors && !value.depth) return false;
  return value.brightness > 0;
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

  const isTinsel = eff.type === "tinsel" || eff.kind === "tinsel";
  if (isTinsel && (eff.sparkle ?? 40) > 0) return true;
  if (eff.type === "icicles" && (eff.sparkle ?? 30) > 0) return true;
  if (eff.blinkMode && eff.blinkMode !== "off") return true;
  if (hasAnimatedAsset(eff.assets, images)) return true;

  return hasAnimatedOverride(eff, eff.segmentOverrides, images);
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
  if (layer.particlesEnabled !== false && layer.density > 0) return true;
  const { gusts, swirl } = windSettings(layer);
  const base = layer.dynamicWind
    ? windChances(layer).calm < 100 && (layer.windLimit ?? DYNAMIC_DEFAULTS.windLimit)
    : layer.wind;
  const wind = !!(base || gusts || swirl);
  return (
    fogOn(layer) &&
    (layer.haze ?? FOG_DEFAULTS.haze) > 0 &&
    !!(wind || (layer.turbulence ?? FOG_DEFAULTS.turbulence))
  );
}
