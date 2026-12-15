import {
  type AtmosphereLayer,
  type CanvasLayer,
  type CanvasWidget,
  type DecorEffect,
  type DecorTrack,
  type DecorWidget,
  type EffectParams,
  isDecorTrack,
  type LineWidget,
  type Point2D,
  type WidgetConfig,
} from "../shared/index.js";
import type { ImageMap } from "./animated-image.js";
import { drawAtmosphere } from "./atmosphere-renderer.js";
import { drawTinselReflections } from "./decor-tinsel.js";
import { buildTrackRuns, drawContourLights, drawEdgesTrack, drawModifiers } from "./draw-track.js";
import {
  createRenderCache,
  num,
  type RenderCache,
  type RenderContext,
  type SmoothCurve,
} from "./math.js";

const DEFAULT_CACHE = createRenderCache();

function resolvePads(
  widget: { pad?: number; pads?: readonly number[] },
  defaultPad: number,
  width: number,
  height: number,
  minimum: number,
): [number, number, number, number] {
  const defP = num(widget.pad, defaultPad, 0, 400);
  let pt = defP;
  let pr = defP;
  let pb = defP;
  let pl = defP;

  if (Array.isArray(widget.pads) && widget.pads.length === 4) {
    pt = num(widget.pads[0], 0, 0, 2000);
    pr = num(widget.pads[1], 0, 0, 2000);
    pb = num(widget.pads[2], 0, 0, 2000);
    pl = num(widget.pads[3], 0, 0, 2000);
  }

  if (pl + pr > width - minimum) {
    const s = Math.max(0, width - minimum) / (pl + pr);
    pl *= s;
    pr *= s;
  }

  if (pt + pb > height - minimum) {
    const s = Math.max(0, height - minimum) / (pt + pb);
    pt *= s;
    pb *= s;
  }

  return [pt, pr, pb, pl];
}

function legacyEffectToTrack(eff: DecorEffect): DecorTrack {
  const kind = eff.attach || (eff.points?.length ? "path" : "edges");

  return {
    id: eff.id || "legacy",
    kind,
    edges: eff.edges,
    corners: eff.corners,
    points: eff.points,
    closed: eff.closed,
    smooth: eff.smooth,
    angle: eff.angle,
    effects: [],
  };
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
  drawAtmosphere({ ...rc, width, height }, layer, visibleAtmospheres);
  ctx.restore();
}

function drawLayers(
  rc: RenderContext,
  layers: readonly CanvasLayer[],
  corners: readonly [Point2D, Point2D, Point2D, Point2D],
): void {
  const [[pl, pt], , [right, bottom]] = corners;
  const iw = right - pl;
  const ih = bottom - pt;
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
    } else if ((layer.kind || layer.attach || "edges") === "edges") {
      drawEdgesTrack(rc, layer, pl, pt, iw, ih, corners);
    } else {
      drawModifiers(
        rc,
        layer.effects,
        (e) => buildTrackRuns(layer, e.type, pl, pt, iw, ih, corners),
        ih,
      );
    }
  }
}

function drawDecorWidget(rc: RenderContext, widget: DecorWidget | CanvasWidget): void {
  const defaultPad = widget.type === "frame" ? 32 : 0;
  const minimum = widget.type === "canvas" ? 1 : 10;
  const [pt, pr, pb, pl] = resolvePads(widget, defaultPad, rc.width, rc.height, minimum);
  const iw = Math.max(minimum, rc.width - pl - pr);
  const ih = Math.max(minimum, rc.height - pt - pb);

  const corners: readonly [Point2D, Point2D, Point2D, Point2D] = [
    [pl, pt],
    [pl + iw, pt],
    [pl + iw, pt + ih],
    [pl, pt + ih],
  ];

  if (widget.type === "frame") {
    drawModifiers(
      rc,
      widget.effects,
      (eff) => {
        const edges = Number.isInteger(eff.edges) ? (eff.edges as number) : 15;
        const out: SmoothCurve[] = [];

        for (let i = 0; i < 4; i++) {
          const a = corners[i];
          const b = corners[(i + 1) % 4];

          if (edges & (1 << i) && a && b) out.push([a, b]);
        }

        return out;
      },
      ih,
    );

    drawTinselReflections(rc);
    return;
  }

  if (widget.type === "canvas") {
    drawLayers(rc, widget.layers, corners);
  } else if (Array.isArray(widget.tracks)) {
    drawLayers(rc, widget.tracks, corners);
  } else if (Array.isArray(widget.effects)) {
    drawModifiers(
      rc,
      widget.effects,
      (eff) => buildTrackRuns(legacyEffectToTrack(eff), eff.type, pl, pt, iw, ih, corners),
      ih,
    );
  }

  drawTinselReflections(rc);
}

function drawLineWidget(rc: RenderContext, widget: LineWidget): void {
  const pad = Math.min(num(widget.pad, 24, 0, 400), Math.floor(Math.min(rc.width, rc.height) / 3));
  let pts: SmoothCurve;
  let refH = Math.max(10, rc.height - pad * 2);

  if (widget.shape === "path" && widget.points && widget.points.length >= 2) {
    pts = widget.points.map(([nx, ny]) => [nx * rc.width, ny * rc.height]);
  } else {
    const angle = (num(widget.angle, 0, -60, 60) * Math.PI) / 180;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const maxHalfX = Math.max(10, (rc.width - pad * 2) / 2) / Math.max(0.1, Math.abs(cosA));
    const maxHalfY =
      Math.abs(sinA) > 0.001 ? Math.max(10, (rc.height - pad * 2) / 2) / Math.abs(sinA) : Infinity;
    const half = Math.min(maxHalfX, maxHalfY);
    const dx = cosA * half;
    const dy = sinA * half;
    const cx = rc.width / 2;
    const cy = Math.min(rc.height / 2, pad + 12 + Math.abs(dy));
    refH = Math.max(10, rc.height - cy - 12);

    pts = [
      [cx - dx, cy - dy],
      [cx + dx, cy + dy],
    ];
  }

  drawModifiers(rc, widget.effects, () => [pts], refH);
  drawTinselReflections(rc);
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

  if (widget.type === "snow") {
    drawAtmosphere(rc, widget);
  } else if (widget.type === "line") {
    drawLineWidget(rc, widget);
  } else {
    drawDecorWidget(rc, widget);
  }
}

function hasAnimatedAsset(
  assets: readonly string[] | undefined,
  single: string | undefined,
  images: ImageMap,
): boolean {
  if (single && images[single]?._gif) return true;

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

    return hasAnimatedAsset(ov.assets, ov.asset, images);
  });
}

function isEffectAnimated(eff: DecorEffect, images: ImageMap): boolean {
  if (eff.visible === false) return false;

  const isTinsel = eff.type === "tinsel" || eff.kind === "tinsel";
  if (isTinsel && (eff.sparkle ?? 40) > 0) return true;
  if (eff.type === "icicles" && (eff.sparkle ?? 30) > 0) return true;
  if (eff.blinkMode && eff.blinkMode !== "off") return true;
  if (hasAnimatedAsset(eff.assets, eff.asset, images)) return true;

  return (
    hasAnimatedOverride(eff, eff.sideOverrides, images) ||
    hasAnimatedOverride(eff, eff.segmentOverrides, images)
  );
}

export function isWidgetAnimated(widget: WidgetConfig, images: ImageMap = {}): boolean {
  if (widget.type === "snow") return true;

  if (widget.type === "canvas") {
    return widget.layers.some(
      (layer) =>
        layer.visible !== false &&
        (!isDecorTrack(layer) || layer.effects.some((effect) => isEffectAnimated(effect, images))),
    );
  }

  if (widget.type !== "line" && Array.isArray(widget.tracks)) {
    return widget.tracks.some(
      (t) => t.visible !== false && (t.effects ?? []).some((e) => isEffectAnimated(e, images)),
    );
  }

  return Array.isArray(widget.effects) && widget.effects.some((e) => isEffectAnimated(e, images));
}
