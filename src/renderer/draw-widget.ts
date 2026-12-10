import {
  type AtmosphereLayer,
  type CanvasLayer,
  type CanvasWidget,
  curveLength,
  type DecorEffect,
  type DecorTrack,
  type DecorWidget,
  type EffectParams,
  isDecorTrack,
  type LineWidget,
  type PathPoint,
  type Point2D,
  smoothPolyline,
  type WidgetConfig,
} from "../shared/index.js";
import type { ImageMap } from "./animated-image.js";
import { drawAtmosphere } from "./atmosphere-renderer.js";
import { drawCap } from "./decor-cap.js";
import { drawIcicles } from "./decor-icicles.js";
import { drawGarland } from "./decor-lights.js";
import { drawTinsel, drawTinselReflections } from "./decor-tinsel.js";
import {
  createRenderCache,
  hash,
  num,
  type PickStates,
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

  if (pl + pr > width - 10) {
    const s = Math.max(0, width - 10) / (pl + pr);
    pl *= s;
    pr *= s;
  }

  if (pt + pb > height - 10) {
    const s = Math.max(0, height - 10) / (pt + pb);
    pt *= s;
    pb *= s;
  }

  return [pt, pr, pb, pl];
}

function capAllowedSides(corners: readonly Point2D[], edges: number): number {
  let mask = 0;
  for (let i = 0; i < 4; i++) {
    if (!(edges & (1 << i))) continue;
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    if (a && b && Math.abs(b[0] - a[0]) > 1) mask |= 1 << i;
  }

  return mask;
}

function drawEffectRun(
  rc: RenderContext,
  eff: DecorEffect,
  pts: SmoothCurve,
  seed: number,
  itemOffset: number,
  forcedSlots: number,
  refH: number,
  pickStates: PickStates,
): number {
  rc.ctx.globalAlpha = 1;
  if (eff.type === "garland") {
    if (eff.kind === "tinsel") {
      drawTinsel(rc, eff, pts, seed);
      return 0;
    }

    return drawGarland(
      rc,
      eff,
      pts,
      eff.kind === "fringe",
      seed,
      itemOffset,
      forcedSlots,
      refH,
      pickStates,
    );
  }

  if (eff.type === "fringe") {
    return drawGarland(rc, eff, pts, true, seed, itemOffset, forcedSlots, refH, pickStates);
  }

  if (eff.type === "tinsel") drawTinsel(rc, eff, pts, seed);
  else if (eff.type === "cap") drawCap(rc, eff, pts, seed);
  else if (eff.type === "icicles") drawIcicles(rc, eff, pts, seed);
  return 0;
}

function drawModifiers(
  rc: RenderContext,
  effects: readonly DecorEffect[] | undefined,
  runFactory: (eff: DecorEffect) => SmoothCurve[],
  refH: number,
  sharedStates: PickStates | null = null,
): void {
  const { ctx } = rc;
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  for (const eff of effects ?? []) {
    if (eff.visible === false) continue;
    const seed = hash(`${eff.id || ""}:${eff.seed || 0}`);
    const runs = runFactory(eff).filter((pts) => pts.length >= 2);
    const runLens = runs.map((pts) => curveLength(pts));
    const totalRunLen = runLens.reduce((a, b) => a + b, 0) || 1;
    const totalCount =
      Number.isInteger(eff.itemCount) && (eff.itemCount ?? 0) >= 1
        ? Math.min(400, eff.itemCount as number)
        : 0;
    let itemOffset = 0;
    const pickStates: PickStates = sharedStates ?? { color: { prev: -1 }, pool: { prev: -1 } };

    runs.forEach((pts, rIdx) => {
      const forcedSlots =
        totalCount > 0
          ? runs.length === 1
            ? totalCount
            : Math.max(1, Math.round((totalCount * (runLens[rIdx] ?? 0)) / totalRunLen))
          : 0;
      itemOffset += drawEffectRun(rc, eff, pts, seed, itemOffset, forcedSlots, refH, pickStates);
    });
  }

  ctx.restore();
}

function buildPathRuns(
  track: DecorTrack,
  pl: number,
  pt: number,
  iw: number,
  ih: number,
): SmoothCurve[] {
  const pts: PathPoint[] = (track.points ?? []).map(([nx, ny, sh]) =>
    sh ? [pl + nx * iw, pt + ny * ih, sh] : [pl + nx * iw, pt + ny * ih],
  );
  if (track.smooth && pts.length >= 3) {
    const curved: SmoothCurve = smoothPolyline(pts, !!track.closed);
    curved._smooth = true;
    return [curved];
  }

  const out: SmoothCurve = pts.map(([x, y]) => [x, y]);
  const first = out[0];
  if (track.closed && out.length >= 3 && first) out.push(first);
  return [out];
}

function buildBarRun(
  angleDeg: number,
  pl: number,
  pt: number,
  iw: number,
  ih: number,
): SmoothCurve[] {
  const angle = (num(angleDeg, 0, -60, 60) * Math.PI) / 180;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const maxHalfX = Math.max(10, iw / 2) / Math.max(0.1, Math.abs(cosA));
  const maxHalfY = Math.abs(sinA) > 0.001 ? Math.max(10, ih / 2) / Math.abs(sinA) : Infinity;
  const half = Math.min(maxHalfX, maxHalfY);
  const dx = cosA * half;
  const dy = sinA * half;
  const cx = pl + iw / 2;
  const cy = Math.min(pt + ih / 2, pt + 12 + Math.abs(dy));
  return [
    [
      [cx - dx, cy - dy],
      [cx + dx, cy + dy],
    ],
  ];
}

function buildTrackRuns(
  track: DecorTrack,
  effType: string,
  pl: number,
  pt: number,
  iw: number,
  ih: number,
  defaultCorners: readonly Point2D[],
): SmoothCurve[] {
  const kind = track.kind || track.attach || "edges";
  if (kind === "path" && track.points && track.points.length >= 2) {
    return buildPathRuns(track, pl, pt, iw, ih);
  }

  if (kind === "bar") {
    return buildBarRun(track.angle ?? 0, pl, pt, iw, ih);
  }

  const c: readonly Point2D[] =
    Array.isArray(track.corners) && track.corners.length === 4
      ? track.corners.map(([nx, ny]) => [pl + nx * iw, pt + ny * ih] as Point2D)
      : defaultCorners;
  const edges = Number.isInteger(track.edges)
    ? (track.edges as number)
    : effType === "cap"
      ? 1
      : 15;
  const allowed = effType === "cap" ? capAllowedSides(c, edges) : edges;
  const out: SmoothCurve[] = [];
  for (let i = 0; i < 4; i++) {
    const a = c[i];
    const b = c[(i + 1) % 4];
    if (allowed & (1 << i) && a && b) out.push([a, b]);
  }

  return out;
}

function drawEdgesTrackWithOverrides(
  rc: RenderContext,
  track: DecorTrack,
  eff: DecorEffect,
  corners: readonly Point2D[],
  ih: number,
): void {
  const ovs = eff.sideOverrides ?? {};
  const edges = Number.isInteger(track.edges)
    ? (track.edges as number)
    : eff.type === "cap"
      ? 1
      : 15;
  const allowed = eff.type === "cap" ? capAllowedSides(corners, edges) : edges;
  const activeSides = [0, 1, 2, 3].filter(
    (i) => Boolean(allowed & (1 << i)) && ovs[String(i)]?.visible !== false,
  );
  const sideLens = activeSides.map((i) => {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    return a && b ? curveLength([a, b]) : 0;
  });
  const totalLen = sideLens.reduce((a, b) => a + b, 0) || 1;
  const sharedStates: PickStates = { color: { prev: -1 }, pool: { prev: -1 } };

  activeSides.forEach((sideIdx, idx) => {
    const ov = ovs[String(sideIdx)];
    const merged: DecorEffect = ov ? { ...eff, ...ov } : { ...eff };
    if (
      !(ov && Number.isInteger(ov.itemCount)) &&
      Number.isInteger(eff.itemCount) &&
      (eff.itemCount ?? 0) >= 1 &&
      activeSides.length > 1
    ) {
      merged.itemCount = Math.max(
        1,
        Math.round(((eff.itemCount as number) * (sideLens[idx] ?? 0)) / totalLen),
      );
    }

    const a = corners[sideIdx];
    const b = corners[(sideIdx + 1) % 4];
    if (a && b) drawModifiers(rc, [merged], () => [[a, b]], ih, sharedStates);
  });
}

function drawEdgesTrack(
  rc: RenderContext,
  track: DecorTrack,
  pl: number,
  pt: number,
  iw: number,
  ih: number,
  defaultCorners: readonly Point2D[],
): void {
  const c: readonly Point2D[] =
    Array.isArray(track.corners) && track.corners.length === 4
      ? track.corners.map(([nx, ny]) => [pl + nx * iw, pt + ny * ih] as Point2D)
      : defaultCorners;

  for (const eff of track.effects ?? []) {
    if (eff.visible === false) continue;
    if (eff.sideOverrides && Object.keys(eff.sideOverrides).length) {
      drawEdgesTrackWithOverrides(rc, track, eff, c, ih);
    } else {
      drawModifiers(
        rc,
        [eff],
        (e) => buildTrackRuns(track, e.type, pl, pt, iw, ih, defaultCorners),
        ih,
      );
    }
  }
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
  ctx.rect(0, 0, width, height);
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
  const [pt, pr, pb, pl] = resolvePads(widget, defaultPad, rc.width, rc.height);
  const iw = Math.max(10, rc.width - pl - pr);
  const ih = Math.max(10, rc.height - pt - pb);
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
  sideOverrides: Record<string, EffectParams> | undefined,
  images: ImageMap,
): boolean {
  if (!sideOverrides) return false;
  return Object.values(sideOverrides).some((ov) => {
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
  return hasAnimatedOverride(eff, eff.sideOverrides, images);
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
