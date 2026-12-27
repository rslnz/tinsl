import { curveLength } from "../shared/geometry/geometry.js";
import { parallelLine, parallelPath } from "../shared/geometry/parallel-line.js";
import {
  DEFAULT_SEGMENT_LENGTH,
  hasNeonMotion,
  ignitionDistance,
  lineColor,
  lineOffset,
  type Neon,
  neonRadius,
  neonRate,
  neonReach,
  wrapTurn,
} from "../shared/widget/neon.js";
import type { DecorEffect, Point2D } from "../shared/widget/schema.js";
import { type ContourRun, contourRuns, hasLocalStyle } from "../shared/zones/contour-runs.js";
import { noise } from "./math.js";
import { createStrip, type Strip, stripSpans } from "./neon-spans.js";
import type { RenderContext } from "./render-cache.js";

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

function prepareStrip(ctx: CanvasRenderingContext2D, strip: Strip) {
  const { neon, shift, length, closed } = strip;
  const layers = strokes(neon);
  const moving = neon.motion === "flow" && neon.colorMode !== "single";
  const fixed = moving ? undefined : stripSpans(ctx, strip, 0);
  const cap = neon.motion === "segment" || strip.ends.length ? "butt" : "round";

  return (target: CanvasRenderingContext2D, cycles: number) => {
    const travel = wrapTurn((neon.reverse ? -1 : 1) * (cycles + shift));
    target.lineCap = cap;

    if (neon.motion === "segment") {
      const lit = (length * (neon.segmentLength ?? DEFAULT_SEGMENT_LENGTH)) / 100;
      target.setLineDash([lit, length - lit]);
      target.lineDashOffset = length * (strip.run.start - travel) + (neon.reverse ? lit : 0);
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

    const core = layer.style === "core";
    ctx.save();
    ctx.lineWidth = layer.width;
    if (core) ctx.strokeStyle = "#fff8fa";

    for (const span of spans) {
      if (!core) ctx.strokeStyle = span.color;
      ctx.globalAlpha = alpha * layer.alpha * span.level;
      ctx.stroke(span.path);
    }

    ctx.restore();
  }

  ctx.globalAlpha = opacity;
}

function prepareLines(
  ctx: CanvasRenderingContext2D,
  value: Neon,
  { curve, loop: closed, sourceEdges }: ReturnType<typeof parallelPath>,
  effect: DecorEffect,
) {
  const pathLength = curveLength(curve);
  const scoped = hasLocalStyle(effect);
  let reach = neonReach(value);

  const lines = Array.from({ length: value.strips }, (_, index) => {
    const points = parallelLine(curve, lineOffset(value, index), closed);
    const length = points === curve ? pathLength : curveLength(points);
    const runs: ContourRun[] = scoped
      ? contourRuns(points, effect, sourceEdges)
      : [{ points, start: 0, end: 1 }];

    const line = { index, closed, pathLength, length };

    return runs.map((run) => {
      const strip = createStrip(value, run, line);
      reach = Math.max(reach, neonReach(strip.neon, value));

      return prepareStrip(ctx, strip);
    });
  });

  return { lines: lines.flat(), reach };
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

    function paint(ctx: CanvasRenderingContext2D, cycles: number) {
      ctx.save();
      ctx.lineJoin = "round";
      for (const line of lines) line(ctx, cycles);
      ctx.restore();
    }

    if (!hasNeonMotion(effect, false)) {
      plan.base(pts, reach + 2, (ctx) => paint(ctx, 0));
      return;
    }

    plan.frame(({ ctx, cache, seconds }) => {
      paint(ctx, cache.effects.cycles(id, seconds, neonRate(value)));
    });
  });
}
