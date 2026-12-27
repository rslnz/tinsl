import {
  colorOffset,
  cyclicPalette,
  lineColor,
  type Neon,
  sectionBlend,
  wrapTurn,
} from "../shared/widget/neon.js";
import type { Point2D } from "../shared/widget/schema.js";
import type { ContourRun } from "../shared/zones/contour-runs.js";
import { tracePath2D } from "./canvas.js";
import { hexToRgb, mixRgb } from "./math.js";
import type { Rgb } from "./render-cache.js";

export interface Strip {
  run: ContourRun;
  neon: Neon;
  length: number;
  closed: boolean;
  sections: number;
  ends: number[];
  shift: number;
  offset: number;
  cyclic: boolean;
  palette: { color: string; rgb: Rgb }[];
}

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

function spanColor({ neon, sections, cyclic, palette }: Strip, at: number): string {
  const count =
    neon.colorMode === "sections" ? sections : cyclic ? palette.length : palette.length - 1;
  const position = at * count;
  const index = Math.floor(position);
  const { from, to, amount } =
    neon.colorMode === "sections"
      ? sectionBlend(position, count, cyclic, neon.transition)
      : { from: index, to: index + 1, amount: position - index };

  const base = palette[from % palette.length] ?? { color: neon.color, rgb: hexToRgb(neon.color) };
  const next = palette[to % palette.length];
  if (!next || base.color === next.color) return base.color;

  return mixRgb(base.rgb, next.rgb, amount);
}

// Pack short sections into gradient stops so every glow pass can share the same path.
function denseColor(ctx: CanvasRenderingContext2D, span: Span, strip: Strip, phase: number) {
  const { neon, sections } = strip;
  const first = span.points[0],
    last = span.points.at(-1);
  const start = wrapTurn(span.start - phase + 1e-10) * sections;
  const length = (span.end - span.start) * sections;

  const color = (n: number) => spanColor(strip, Math.max(0, Math.min(1 - 1e-10, n / sections)));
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
  strip: Strip,
  span: Span,
  phase: number,
): string | CanvasGradient {
  const { neon, sections } = strip;
  if (dense(neon, sections)) return denseColor(ctx, span, strip, phase);
  if (neon.colorMode === "single") return neon.color;

  const colorAt = (at: number) => spanColor(strip, (at - phase + 1) % 1);

  const first = span.points[0];
  const last = span.points.at(-1);
  if (!first || !last || distance(first, last) < 0.001) return colorAt((span.start + span.end) / 2);

  const start = colorAt(span.start + 1e-8);
  const end = colorAt(span.end - 1e-8);
  if (start === end) return start;

  const gradient = ctx.createLinearGradient(...first, ...last);
  gradient.addColorStop(0, start);
  gradient.addColorStop(1, end);
  return gradient;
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

interface Line {
  index: number;
  closed: boolean;
  pathLength: number;
  length: number;
}

export function createStrip(base: Neon, run: ContourRun, line: Line): Strip {
  const { index, closed, pathLength, length } = line;
  const local = { ...base, ...run.patch?.neon };
  const sections = Math.min(384, Math.max(1, Math.round(pathLength / local.sectionLength)));
  const segment = local.motion === "segment";

  const neon: Neon = {
    ...local,
    color: lineColor(local, index),
    colorMode: segment ? "single" : local.colorMode,
  };

  return {
    neon,
    run,
    closed,
    length,
    sections,
    ends: segment ? [] : spanBreaks(local, sections),
    cyclic: cyclicPalette(local, closed),
    palette:
      neon.colorMode === "single"
        ? []
        : neon.colors.map((color) => ({ color, rgb: hexToRgb(color) })),
    shift: wrapTurn((index * base.phase) / 100),
    offset: colorOffset(local, index, sections),
  };
}

function shiftBreaks(ends: number[], phase: number): number[] {
  if (phase === 0) return ends;

  return [...ends.map((end) => (end + phase) % 1), phase]
    .filter((end) => end > 1e-8 && end < 1 - 1e-8)
    .sort((a, b) => a - b);
}

export function stripSpans(ctx: CanvasRenderingContext2D, strip: Strip, travel: number) {
  const { neon, length, closed, ends, offset } = strip;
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
    path: tracePath2D(span.points, span.closed),
    color: paintColor(ctx, strip, span, phase),
    at: (span.start + span.end) / 2,
    level: 1,
  }));
}
