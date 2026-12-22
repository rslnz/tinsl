import type { Point2D, WidgetConfig } from "../shared/index.js";
import type { ZonePlan } from "./lights/zone-plan.js";
import type { RenderContext, Sprite } from "./math.js";

export function pointsKey(pts: readonly Point2D[]): string {
  const n = pts.length;
  if (!n) return "0";
  const a = pts[0] as Point2D;
  const m = pts[n >> 1] as Point2D;
  const b = pts[n - 1] as Point2D;
  return `${n}:${a[0].toFixed(2)},${a[1].toFixed(2)}:${m[0].toFixed(2)},${m[1].toFixed(2)}:${b[0].toFixed(2)},${b[1].toFixed(2)}`;
}

type Paint = (rc: RenderContext) => void;
type StaticPatch = (
  outline: readonly Point2D[],
  margin: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
) => void;

export interface EffectPlan {
  base: StaticPatch;
  frame: (paint: Paint) => void;
}

interface WireLayout {
  curve: Point2D[];
  layout: { step: number; offset: number };
}

const MAX_PIXELS = (16 * 1024 * 1024) / 4;

export class EffectCache {
  private contours = new Map<string, ZonePlan>();
  private wires = new Map<string, WireLayout>();
  private stamps = new WeakMap<Sprite, Map<string, Sprite>>();
  private stampCount = 0;
  private stampBudget = 0;
  private firstFrame = true;
  private widget?: WidgetConfig;
  private width = 0;
  private height = 0;
  private remaining = MAX_PIXELS;
  private clocks = new Map<string, { seconds: number; rate: number; cycles: number }>();
  private runs = new Map<string, Paint[]>();

  clear() {
    this.widget = undefined;
    this.runs.clear();
    this.contours.clear();
    this.wires.clear();
    this.clocks.clear();
    this.stamps = new WeakMap();
  }
  begin(widget: WidgetConfig, canvas: HTMLCanvasElement): void {
    if (this.widget === widget && this.width === canvas.width && this.height === canvas.height) {
      // Spread rasterization across frames and skip single-frame previews.
      this.firstFrame = false;
      this.stampBudget = 8;
      return;
    }

    if (this.clocks.size) {
      const active = new Set(
        widget.layers.flatMap((layer) =>
          "effects" in layer ? layer.effects.map((effect) => effect.id) : [],
        ),
      );
      for (const id of this.clocks.keys()) if (!active.has(id)) this.clocks.delete(id);
    }

    this.firstFrame = true;
    this.stamps = new WeakMap();
    this.stampCount = 0;
    this.stampBudget = 0;

    this.width = canvas.width;
    this.height = canvas.height;

    this.widget = widget;
    this.remaining = MAX_PIXELS;
    this.runs.clear();
    this.contours.clear();
    this.wires.clear();
  }

  // Integrate only new frames. Editing the rate must not rescale elapsed playback.
  cycles(id: string, seconds: number, rate: number): number {
    const prev = this.clocks.get(id);
    const cycles =
      prev && seconds >= prev.seconds
        ? prev.cycles + (seconds - prev.seconds) * prev.rate
        : seconds * rate;
    this.clocks.set(id, { seconds, rate, cycles });
    return cycles;
  }

  drawBulb(ctx: CanvasRenderingContext2D, sprite: Sprite): void {
    if (this.firstFrame) {
      ctx.drawImage(sprite.canvas, sprite.x, sprite.y, sprite.w, sprite.h);
      return;
    }

    const matrix = ctx.getTransform();
    const x = Math.floor(matrix.e);
    const y = Math.floor(matrix.f);
    const { a, b, c, d } = matrix;
    const key = [a, b, c, d, matrix.e - x, matrix.f - y].join("|");
    const variants = this.stamps.get(sprite);
    let stamp = variants?.get(key);

    if (!stamp && this.stampBudget && this.stampCount < 192) {
      stamp = this.bakeBulb(sprite, matrix, x, y);

      if (stamp) {
        if (variants) variants.set(key, stamp);
        else this.stamps.set(sprite, new Map([[key, stamp]]));
      }
    }

    if (!stamp) {
      ctx.drawImage(sprite.canvas, sprite.x, sprite.y, sprite.w, sprite.h);
      return;
    }

    ctx.save();
    ctx.resetTransform();
    ctx.drawImage(stamp.canvas, x + stamp.x, y + stamp.y);
    ctx.restore();
  }

  private bakeBulb(sprite: Sprite, matrix: DOMMatrix, x: number, y: number): Sprite | undefined {
    const { a, b, c, d, e, f } = matrix;
    const dx = e - x;
    const dy = f - y;
    const cx = sprite.x + sprite.w / 2;
    const cy = sprite.y + sprite.h / 2;
    const midX = a * cx + c * cy + dx;
    const midY = b * cx + d * cy + dy;
    const rx = (Math.abs(a * sprite.w) + Math.abs(c * sprite.h)) / 2;
    const ry = (Math.abs(b * sprite.w) + Math.abs(d * sprite.h)) / 2;

    const left = Math.floor(midX - rx) - 1;
    const top = Math.floor(midY - ry) - 1;
    const w = Math.ceil(midX + rx) + 1 - left;
    const h = Math.ceil(midY + ry) + 1 - top;
    if (!(w * h >= 1024 && w * h <= this.remaining) || w > 1024 || h > 1024) return;

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.setTransform(a, b, c, d, dx - left, dy - top);
    ctx.drawImage(sprite.canvas, sprite.x, sprite.y, sprite.w, sprite.h);

    this.remaining -= w * h;
    this.stampCount++;
    this.stampBudget--;
    return { canvas, x: left, y: top, w, h };
  }

  contour(key: string, prepare: () => import("./lights/zone-plan.js").ZonePlan) {
    const hit = this.contours.get(key);
    if (hit) return hit;
    const layout = prepare();
    if (this.contours.size < 64) this.contours.set(key, layout);
    return layout;
  }

  wire(key: string, prepare: () => WireLayout): WireLayout {
    const hit = this.wires.get(key);
    if (hit) return hit;

    const layout = prepare();
    if (this.wires.size < 64) this.wires.set(key, layout);
    return layout;
  }

  draw(rc: RenderContext, key: string, prepare: (plan: EffectPlan) => void): void {
    const { ctx } = rc;
    if (this.firstFrame) {
      prepare({
        base: (_, __, paint) => paint(ctx),
        frame: (paint) => paint(rc),
      });
      return;
    }

    const { a, b, c, d, e, f } = ctx.getTransform();
    const id = `${a},${b},${c},${d},${e},${f}:${key}`;
    const hit = this.runs.get(id);

    if (hit) {
      for (const paint of hit) paint(rc);
      return;
    }

    const passes: Paint[] = [];
    const cacheable = !b && !c && a > 0 && d > 0 && this.runs.size < 64;

    prepare({
      base: (outline, margin, paint) => {
        const base = cacheable && this.raster(ctx, outline, margin, paint);
        passes.push(base || ((frame) => paint(frame.ctx)));
      },
      frame: (paint) => passes.push(paint),
    });

    if (cacheable) this.runs.set(id, passes);
    for (const paint of passes) paint(rc);
  }

  private raster(
    ctx: CanvasRenderingContext2D,
    outline: readonly Point2D[],
    margin: number,
    paint: (ctx: CanvasRenderingContext2D) => void,
  ): Paint | undefined {
    const matrix = ctx.getTransform();
    const [left, top, width, height] = bounds(outline, margin, matrix, ctx.canvas);
    const { a, d, e, f } = matrix;
    const pixels = width * height;

    if (!(width > 0 && height > 0 && pixels <= this.remaining) || width > 8192 || height > 8192)
      return;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const buffer = canvas.getContext("2d");
    if (!buffer) return;

    buffer.lineCap = ctx.lineCap;
    buffer.lineJoin = ctx.lineJoin;
    buffer.setTransform(a, 0, 0, d, e - left, f - top);
    paint(buffer);
    this.remaining -= pixels;

    // Blit in physical pixels to avoid resampling antialiased edges.
    return ({ ctx: target }) => {
      target.save();
      target.resetTransform();
      target.drawImage(canvas, left, top);
      target.restore();
    };
  }
}

function bounds(
  points: readonly Point2D[],
  margin: number,
  { a: sx, d: sy, e: tx, f: ty }: DOMMatrix,
  canvas: HTMLCanvasElement,
): [number, number, number, number] {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;

  for (const [x, y] of points) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }

  // Canvas shadows are sized in device pixels, independently of the transform.
  const pad = Math.ceil(margin * Math.max(1, sx, sy)) + 2;
  const x = Math.max(0, Math.floor(left * sx + tx) - pad);
  const y = Math.max(0, Math.floor(top * sy + ty) - pad);

  const x2 = Math.min(canvas.width, Math.ceil(right * sx + tx) + pad);
  const y2 = Math.min(canvas.height, Math.ceil(bottom * sy + ty) + pad);
  return [x, y, x2 - x, y2 - y];
}
