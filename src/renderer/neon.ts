import { curveLength } from "../shared/geometry/geometry.js";
import { parallelLine, parallelPath } from "../shared/geometry/parallel-line.js";
import {
  colorOffset,
  cyclicPalette,
  DEFAULT_SEGMENT_LENGTH,
  ignitionDistance,
  lineColor,
  lineOffset,
  type Neon,
  neonRadius,
  neonRate,
  neonReach,
  sectionBlend,
  wrapTurn,
} from "../shared/widget/neon.js";
import type { DecorEffect, Point2D } from "../shared/widget/schema.js";
import { type ContourRun, contourRuns, hasLocalStyle } from "../shared/zones/contour-runs.js";
import { hexToRgb, mixRgb, noise, type RenderContext } from "./math.js";

interface Span {
  points: Point2D[];
  start: number;
  end: number;
  closed: boolean;
}

function distance(a: Point2D, b: Point2D): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function split(pts: Point2D[], ends: number[], length: number, closed: boolean): Span[] {
  if (ends.length === 0) return [{ points: pts, start: 0, end: 1, closed }];

  const spans: Span[] = [];
  const first = pts[0];
  if (!first) return [];

  let points = [first];
  let walked = 0;
  for (let i = 1; i < pts.length; i++) {
    const from = pts[i - 1];
    const to = pts[i];
    if (!from || !to) continue;

    const step = distance(from, to);
    if (step < 0.001) continue;

    let end = ends[spans.length];
    while (end !== undefined) {
      const t = (end * length - walked) / step;
      if (t > 1) break;

      const point: Point2D = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
      points.push(point);
      spans.push({ points, start: spans.at(-1)?.end ?? 0, end, closed: false });
      points = [point];
      end = ends[spans.length];
    }

    walked += step;
    points.push(to);
  }

  spans.push({ points, start: spans.at(-1)?.end ?? 0, end: 1, closed: false });
  return spans;
}

// A color break on a corner otherwise leaves two butt caps and an empty outer quadrant.
function joinSpans(spans: Span[], closed: boolean): void {
  if (spans.length < 2) return;
  spans.forEach((span, i) => {
    const end = span.points.at(-1);
    const next = spans[i + 1] ?? (closed ? spans[0] : undefined);
    if (!end || !next) return;
    const ahead = next.points.find((point) => distance(point, end) > 0.001);
    if (!ahead) return;
    const t = Math.min(0.5, 0.45 / distance(end, ahead));
    span.points.push([end[0] + (ahead[0] - end[0]) * t, end[1] + (ahead[1] - end[1]) * t]);
  });
}

function pathOf(points: Point2D[], closed: boolean): Path2D {
  const path = new Path2D();
  for (const [x, y] of points) path.lineTo(x, y);
  if (closed) path.closePath();
  return path;
}

function level(neon: Neon, at: number, time: number, closed: boolean, shift: number): number {
  if (neon.depth === 0) return 1;

  const clock = time + shift;
  const travel = neon.reverse ? -clock : clock;
  let wave = 1;
  if (neon.motion === "pulse") wave = (1 + Math.sin(clock * 2 * Math.PI)) / 2;
  if (neon.motion === "flicker") wave = 0.25 + 0.75 * noise(Math.floor(clock), 31);
  if (neon.motion === "flow") wave = 0.5 + 0.5 * Math.cos((at - travel) * 2 * Math.PI);
  if (neon.motion === "chase") wave = (0.5 + 0.5 * Math.cos((at - travel) * 6 * Math.PI)) ** 4;
  if (neon.motion === "ignition") {
    const sweep = ignitionDistance(neon, at, closed);
    const phase = wrapTurn(clock);
    const lit = Math.min(1, Math.max(0, (phase / 0.7 - sweep) * 12));
    wave = lit * Math.min(1, (1 - phase) / 0.12);
  }

  return 1 - ((1 - wave) * neon.depth) / 100;
}

function spanColor(neon: Neon, at: number, sections: number, closed: boolean): string {
  if (neon.colorMode === "single") return neon.color;

  const palette = neon.colors;
  const count =
    neon.colorMode === "sections" ? sections : closed ? palette.length : palette.length - 1;
  const position = at * count;
  const index = Math.floor(position);
  const { from, to, amount } =
    neon.colorMode === "sections"
      ? sectionBlend(position, count, closed, neon.transition)
      : { from: index, to: index + 1, amount: position - index };
  const base = palette[from % palette.length] ?? neon.color;
  const next = palette[to % palette.length] ?? base;
  if (base === next) return base;
  return mixRgb(hexToRgb(base), hexToRgb(next), amount);
}

interface Stroke {
  width: number;
  alpha: number;
  style: "color" | "core";
}

function strokes(neon: Neon): Stroke[] {
  const { width, glow } = neon;
  const spread = neonRadius(neon);
  const halo = [1, 0.76, 0.55, 0.37, 0.23, 0.12].map<Stroke>((scale, i) => ({
    width: width + 2 * spread * scale,
    alpha: (glow / 100) * (0.025 + i * 0.027),
    style: "color",
  }));
  const body: Stroke[] = [
    { width, alpha: 0.9, style: "color" },
    { width: width * 0.76, alpha: 0.15, style: "core" },
    { width: width * 0.47, alpha: 0.28, style: "core" },
    { width: width * 0.2, alpha: 0.36, style: "core" },
  ];
  return [...halo, ...body];
}

// Pack short sections into gradient stops so every glow pass can share the same path.
function denseColor(
  ctx: CanvasRenderingContext2D,
  span: Span,
  neon: Neon,
  sections: number,
  phase: number,
  closed: boolean,
) {
  const first = span.points[0],
    last = span.points.at(-1);
  const start = wrapTurn(span.start - phase + 1e-10) * sections;
  const length = (span.end - span.start) * sections;
  const color = (n: number) =>
    spanColor(neon, Math.max(0, Math.min(1 - 1e-10, n / sections)), sections, closed);
  if (!first || !last || length <= 1e-7 || distance(first, last) < 0.001) return color(start);
  const gradient = ctx.createLinearGradient(...first, ...last);
  gradient.addColorStop(0, color(start));
  const half = neon.transition / 200;
  for (let i = Math.floor(start); i <= Math.ceil(start + length); i++) {
    for (const sign of [-1, 1]) {
      const stop = (i + sign * half - start) / length;
      if (stop > 0 && stop < 1) gradient.addColorStop(stop, color(i + sign * 0.5));
    }
  }

  gradient.addColorStop(1, color(start + length - 1e-8));
  return gradient;
}

function dense(neon: Neon, sections: number): boolean {
  return neon.colorMode === "sections" && sections > 96;
}

function paintColor(
  ctx: CanvasRenderingContext2D,
  neon: Neon,
  span: Span,
  sections: number,
  closed: boolean,
  phase: number,
): string | CanvasGradient {
  if (dense(neon, sections)) return denseColor(ctx, span, neon, sections, phase, closed);
  const mid = (span.start + span.end) / 2;
  const colorAt = (at: number) => spanColor(neon, (at - phase + 1) % 1, sections, closed);
  const color = colorAt(mid);
  if (neon.colorMode === "single") return color;

  const first = span.points[0];
  const last = span.points.at(-1);
  if (!first || !last || distance(first, last) < 0.001) return color;

  const start = colorAt(span.start + 1e-8);
  const end = colorAt(span.end - 1e-8);
  if (start === end) return start;

  const gradient = ctx.createLinearGradient(...first, ...last);
  gradient.addColorStop(0, start);
  gradient.addColorStop(1, end);
  return gradient;
}

function shiftBreaks(ends: number[], phase: number): number[] {
  if (phase === 0) return ends;

  return [...ends.map((end) => (end + phase) % 1), phase]
    .filter((end) => end > 1e-8 && end < 1 - 1e-8)
    .sort((a, b) => a - b);
}

interface Strip {
  run: ContourRun;
  neon: Neon;
  length: number;
  closed: boolean;
  sections: number;
  ends: number[];
  shift: number;
  offset: number;
  cyclic: boolean;
}

function stripSpans(ctx: CanvasRenderingContext2D, strip: Strip, travel: number) {
  const { neon, length, closed, sections, ends, offset, cyclic } = strip;
  const phase = wrapTurn(offset + (neon.motion === "flow" ? travel : 0));
  const { start, end, points } = strip.run;
  const fraction = end - start;
  const loop = closed && start === 0 && end === 1;
  const breaks = shiftBreaks(ends, phase);
  const stops =
    fraction === 1
      ? breaks
      : breaks.filter((t) => t > start + 1e-8 && t < end - 1e-8).map((t) => (t - start) / fraction);
  const parts = split(points, stops, length * fraction, loop);
  joinSpans(parts, loop);
  if (fraction !== 1)
    for (const span of parts) {
      span.start = start + fraction * span.start;
      span.end = start + fraction * span.end;
    }

  return parts.map((span) => ({
    path: pathOf(span.points, span.closed),
    color: paintColor(ctx, neon, span, sections, cyclic, phase),
    at: (span.start + span.end) / 2,
    level: 1,
  }));
}

function prepareStrip(ctx: CanvasRenderingContext2D, strip: Strip, layers: Stroke[]) {
  const { neon, shift, length, closed } = strip;
  const moving = neon.motion === "flow" && neon.colorMode !== "single";
  const fixed = moving ? undefined : stripSpans(ctx, strip, 0);
  return (target: CanvasRenderingContext2D, cycles: number) => {
    const travel = wrapTurn((neon.reverse ? -1 : 1) * (cycles + shift));
    if (neon.motion === "segment") {
      const lit = (length * (neon.segmentLength ?? DEFAULT_SEGMENT_LENGTH)) / 100;
      target.setLineDash([lit, length - lit]);
      target.lineDashOffset = length * (strip.run.start - travel) + (neon.reverse ? lit : 0);
      target.lineCap = "butt";
    }

    const spans = fixed ?? stripSpans(target, strip, travel);
    for (const span of spans) span.level = level(neon, span.at, cycles, closed, shift);
    drawStrip(target, spans, layers, neon.brightness);
  };
}

function drawStrip(
  ctx: CanvasRenderingContext2D,
  spans: ReturnType<typeof stripSpans>,
  layers: Stroke[],
  brightness: number,
): void {
  if (!brightness) return;
  const opacity = ctx.globalAlpha;
  const alpha = (opacity * brightness) / 100;
  for (const layer of layers) {
    if (layer.alpha === 0) continue;

    ctx.save();
    ctx.lineWidth = layer.width;
    const tint = layer.style === "core" ? "#fff8fa" : undefined;
    for (const span of spans) {
      ctx.strokeStyle = tint ?? span.color;
      ctx.globalAlpha = alpha * layer.alpha * span.level;
      ctx.stroke(span.path);
    }

    ctx.restore();
  }

  ctx.globalAlpha = opacity;
}

function spanBreaks(neon: Neon, sections: number): number[] {
  if (dense(neon, sections)) return Array.from({ length: 63 }, (_, i) => (i + 1) / 64);
  const animated = neon.depth > 0 && ["flow", "chase", "ignition"].includes(neon.motion);
  const sectionsMode = neon.colorMode === "sections";
  const detail = neon.colorMode === "gradient" || animated;
  const ends: number[] = [];
  // One gradient spans a short transition. Splitting it at its center doubles the paint cost.
  if (sectionsMode && neon.transition > 0) {
    const half = neon.transition / 200;
    for (let i = 0; i < sections; i++) ends.push((i + half) / sections, (i + 1 - half) / sections);
  } else if (sectionsMode) {
    for (let i = 1; i < sections; i++) ends.push(i / sections);
  }

  if (detail && (!sectionsMode || sections < 32 || neon.motion === "chase")) {
    for (let i = 1; i < 96; i++) ends.push(i / 96);
  }

  ends.sort((a, b) => a - b);
  return ends.filter((end, i) => end - (ends[i - 1] ?? 0) > 1e-8);
}

function prepareLines(
  ctx: CanvasRenderingContext2D,
  value: Neon,
  { curve, loop: closed, sourceEdges }: ReturnType<typeof parallelPath>,
  effect: DecorEffect,
) {
  const length = curveLength(curve);
  const scoped = hasLocalStyle(effect);
  let reach = neonReach(value);
  const lines = Array.from({ length: value.strips }, (_, i) => {
    const points = parallelLine(curve, lineOffset(value, i), closed);
    const total = points === curve ? length : curveLength(points);
    const runs: ContourRun[] = scoped
      ? contourRuns(points, effect, sourceEdges)
      : [{ points, start: 0, end: 1 }];
    return runs.map((run) => {
      const local = { ...value, ...run.patch?.neon };
      const sections = Math.min(384, Math.max(1, Math.round(length / local.sectionLength)));
      const ends = local.motion === "segment" ? [] : spanBreaks(local, sections);
      const neon: Neon = {
        ...local,
        color: lineColor(local, i),
        colorMode: local.motion === "segment" ? "single" : local.colorMode,
      };
      reach = Math.max(reach, neonReach(local, value));
      const paint = prepareStrip(
        ctx,
        {
          neon,
          run,

          closed,
          sections,
          ends,
          cyclic: cyclicPalette(local, closed),
          length: total,
          shift: wrapTurn((i * value.phase) / 100),
          offset: colorOffset(local, i, sections),
        },
        strokes(local),
      );
      return (target: CanvasRenderingContext2D, cycles: number) => {
        target.lineCap = ends.length ? "butt" : "round";
        paint(target, cycles);
      };
    });
  }).flat();
  return { lines, reach };
}

function drawDot(rc: RenderContext, neon: Neon, at: Point2D, id: string) {
  const cycles = rc.cache.effects.cycles(id, rc.seconds, neonRate(neon));
  const alpha = (rc.ctx.globalAlpha * (level(neon, 0, cycles, false, 0) * neon.brightness)) / 100;
  const { ctx } = rc;
  ctx.save();
  for (const layer of strokes(neon)) {
    ctx.fillStyle = layer.style === "core" ? "#fff8fa" : lineColor(neon, 0);
    ctx.globalAlpha = layer.alpha * alpha;
    ctx.beginPath();
    ctx.arc(at[0], at[1], layer.width / 2, 0, 2 * Math.PI);
    ctx.fill();
  }

  ctx.restore();
}

export function drawNeon(
  rc: RenderContext,
  effect: DecorEffect,
  pts: Point2D[],
  closed: boolean,
  slot: string,
): void {
  const { id, neon: value } = effect;
  if (!value || !pts.length || (!value.brightness && !hasLocalStyle(effect))) return;
  if (pts.length === 1 && pts[0]) {
    drawDot(rc, value, pts[0], id);
    return;
  }

  rc.cache.effects.draw(rc, `neon:${slot}:${rc.width}:${rc.height}`, (plan) => {
    const path = parallelPath(pts, closed);
    if (path.curve.length < 2) return;
    const { lines, reach } = prepareLines(rc.ctx, value, path, effect);
    if (value.motion === "off") {
      plan.base(pts, reach + 2, (ctx) => {
        ctx.save();
        ctx.lineJoin = "round";
        for (const line of lines) line(ctx, 0);
        ctx.restore();
      });
      return;
    }

    plan.frame((frame) => {
      const { ctx, cache, seconds } = frame;
      const cycles = cache.effects.cycles(id, seconds, neonRate(value));
      ctx.save();
      ctx.lineJoin = "round";
      for (const line of lines) line(ctx, cycles);
      ctx.restore();
    });
  });
}
