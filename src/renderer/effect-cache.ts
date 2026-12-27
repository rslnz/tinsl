import type { Point2D, WidgetConfig } from "../shared/index.js";
import { createCanvas } from "./canvas.js";
import {
  pointsKey,
  rasterBounds,
  type TrackSignature,
  trackSignaturesOf,
} from "./effect-bounds.js";
import type { ZonePlan } from "./lights/zone-plan.js";
import type { RenderContext, Sprite } from "./render-cache.js";

export { pointsKey };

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

interface RunEntry {
  trackId: string;
  passes: Paint[];
  pixels: number;
}

interface Tracked<T> {
  trackId: string;
  value: T;
}

interface StampRecord {
  trackId: string;
  sprite: WeakRef<Sprite>;
  key: string;
  hint: number;
  pixels: number;
}

const MAX_PIXELS = (32 * 1024 * 1024) / 4;
const MAX_STAMPS = 192;
const MIN_STAMP_PIXELS = 1024;

export class EffectCache {
  private contours = new Map<string, Tracked<ZonePlan>>();
  private wires = new Map<string, Tracked<WireLayout>>();
  private stamps = new WeakMap<Sprite, Map<string, Sprite>>();
  private stampOrder: StampRecord[] = [];
  private stampHints?: Set<number>;
  private stampBudget = 0;
  private changedTracks = new Set<string>();
  private currentTrack = "";
  private widget?: WidgetConfig;
  private trackSignatures = new Map<string, TrackSignature>();
  private width = 0;
  private height = 0;
  private remaining = MAX_PIXELS;
  private clocks = new Map<string, { seconds: number; rate: number; cycles: number }>();
  private runs = new Map<string, RunEntry>();

  private resetCaches() {
    this.runs.clear();
    this.contours.clear();
    this.wires.clear();
    this.clearStamps();
    this.stampBudget = 0;
    this.remaining = MAX_PIXELS;
  }

  clear() {
    this.widget = undefined;
    this.trackSignatures.clear();
    this.changedTracks.clear();
    this.currentTrack = "";
    this.clocks.clear();
    this.width = 0;
    this.height = 0;
    this.resetCaches();
  }

  track(id: string): void {
    this.currentTrack = id;
  }

  private pruneDeadStamps(): void {
    if (!this.stampOrder.length) return;
    let write = 0;
    for (const record of this.stampOrder) {
      if (record.sprite.deref()) {
        this.stampOrder[write++] = record;
      } else {
        this.remaining += record.pixels;
      }
    }

    this.stampOrder.length = write;
  }

  private dropStamp(record: StampRecord): void {
    const sprite = record.sprite.deref();
    if (!sprite || this.stamps.get(sprite)?.delete(record.key)) {
      this.remaining += record.pixels;
    }
  }

  clearStamps(): void {
    for (const record of this.stampOrder) this.remaining += record.pixels;
    this.stamps = new WeakMap();
    this.stampOrder = [];
    this.stampHints = undefined;
  }

  private evictTrack(trackId: string): void {
    for (const [id, entry] of this.runs) {
      if (entry.trackId !== trackId) continue;
      this.remaining += entry.pixels;
      this.runs.delete(id);
    }

    for (const [id, entry] of this.contours) {
      if (entry.trackId === trackId) this.contours.delete(id);
    }

    for (const [id, entry] of this.wires) {
      if (entry.trackId === trackId) this.wires.delete(id);
    }

    if (!this.stampOrder.length) return;
    const kept: StampRecord[] = [];
    for (const record of this.stampOrder) {
      if (record.trackId === trackId) this.dropStamp(record);
      else kept.push(record);
    }

    this.stampOrder = kept;
  }

  private resetAll(
    widget: WidgetConfig,
    canvas: HTMLCanvasElement,
    nextSigs: Map<string, TrackSignature>,
  ) {
    this.changedTracks = new Set(nextSigs.keys());
    this.width = canvas.width;
    this.height = canvas.height;
    this.widget = widget;
    this.trackSignatures = nextSigs;
    this.resetCaches();
  }

  private pruneClocks(widget: WidgetConfig): void {
    if (!this.clocks.size) return;
    const active = new Set(
      widget.layers.flatMap((layer) =>
        "effects" in layer ? layer.effects.map((effect) => effect.id) : [],
      ),
    );
    for (const id of this.clocks.keys()) if (!active.has(id)) this.clocks.delete(id);
  }

  private diffTracks(nextSigs: Map<string, TrackSignature>): void {
    this.changedTracks.clear();
    for (const id of this.trackSignatures.keys()) {
      if (!nextSigs.has(id)) this.evictTrack(id);
    }

    for (const [id, sig] of nextSigs) {
      const prior = this.trackSignatures.get(id);
      if (prior?.frame !== sig.frame || prior.content !== sig.content) {
        this.evictTrack(id);
        this.changedTracks.add(id);
      }
    }
  }

  begin(widget: WidgetConfig, canvas: HTMLCanvasElement): void {
    this.currentTrack = "";
    this.pruneDeadStamps();
    const sameSize = this.width === canvas.width && this.height === canvas.height;
    if (sameSize && this.widget === widget) {
      // Spread rasterization across frames and skip single-frame previews.
      this.changedTracks.clear();
      this.stampBudget = 8;
      return;
    }

    this.pruneClocks(widget);
    const nextSigs = trackSignaturesOf(widget, this.trackSignatures);
    if (!sameSize || !this.widget) {
      this.resetAll(widget, canvas, nextSigs);
      return;
    }

    this.diffTracks(nextSigs);
    this.widget = widget;
    this.trackSignatures = nextSigs;
    this.stampBudget = 8;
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

  private get canBakeStamp(): boolean {
    return (
      this.stampBudget > 0 &&
      this.stampOrder.length < MAX_STAMPS &&
      this.remaining >= MIN_STAMP_PIXELS
    );
  }

  private resolveStamp(
    sprite: Sprite,
    matrix: DOMMatrix,
    x: number,
    y: number,
    variants: Map<string, Sprite> | undefined,
  ): Sprite | undefined {
    const { a, b, c, d } = matrix;
    const dx = matrix.e - x,
      dy = matrix.f - y;
    const hint = b + dx + dy;
    const canBake = this.canBakeStamp;

    // A missing sum proves a miss. Collisions and stale hints after eviction
    // only cost an extra lookup against the exact transform.
    if (!canBake) {
      this.stampHints ??= new Set(this.stampOrder.map((stamp) => stamp.hint));
      if (!this.stampHints.has(hint)) return;
    }

    const key = [a, b, c, d, dx, dy].join("|");
    const hit = variants?.get(key);
    if (hit || !canBake) return hit;

    const stamp = this.bakeBulb(sprite, matrix, x, y);
    if (!stamp) return;

    if (variants) variants.set(key, stamp);
    else this.stamps.set(sprite, new Map([[key, stamp]]));
    this.stampHints = undefined;
    this.stampOrder.push({
      trackId: this.currentTrack,
      sprite: new WeakRef(sprite),
      key,
      hint,
      pixels: stamp.w * stamp.h,
    });
    return stamp;
  }

  drawBulb(ctx: CanvasRenderingContext2D, sprite: Sprite): void {
    if (this.changedTracks.has(this.currentTrack)) {
      ctx.drawImage(sprite.canvas, sprite.x, sprite.y, sprite.w, sprite.h);
      return;
    }

    const variants = this.stamps.get(sprite);
    if (!variants?.size && !this.canBakeStamp) {
      ctx.drawImage(sprite.canvas, sprite.x, sprite.y, sprite.w, sprite.h);
      return;
    }

    const matrix = ctx.getTransform();
    const x = Math.floor(matrix.e);
    const y = Math.floor(matrix.f);
    const stamp = this.resolveStamp(sprite, matrix, x, y, variants);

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
    if (!(w * h >= MIN_STAMP_PIXELS && w * h <= this.remaining) || w > 1024 || h > 1024) return;

    const surface = createCanvas(w, h);
    if (!surface) return;
    const { canvas, ctx } = surface;

    ctx.setTransform(a, b, c, d, dx - left, dy - top);
    ctx.drawImage(sprite.canvas, sprite.x, sprite.y, sprite.w, sprite.h);

    this.remaining -= w * h;
    this.stampBudget--;
    return { canvas, x: left, y: top, w, h };
  }

  private cached<T>(map: Map<string, Tracked<T>>, key: string, prepare: () => T): T {
    const hit = map.get(key);
    if (hit) return hit.value;
    const value = prepare();
    if (map.size < 64) map.set(key, { trackId: this.currentTrack, value });
    return value;
  }

  contour(key: string, prepare: () => ZonePlan): ZonePlan {
    return this.cached(this.contours, key, prepare);
  }

  wire(key: string, prepare: () => WireLayout): WireLayout {
    return this.cached(this.wires, key, prepare);
  }

  draw(rc: RenderContext, key: string, prepare: (plan: EffectPlan) => void): void {
    const { ctx } = rc;
    if (this.changedTracks.has(this.currentTrack)) {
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
      for (const paint of hit.passes) paint(rc);
      return;
    }

    const passes: Paint[] = [];
    let pixels = 0;
    const cacheable = !b && !c && a > 0 && d > 0 && this.runs.size < 64;

    prepare({
      base: (outline, margin, paint) => {
        const baked = cacheable && this.raster(ctx, outline, margin, paint);
        if (baked) {
          pixels += baked.pixels;
          passes.push(baked.paint);
        } else passes.push((frame) => paint(frame.ctx));
      },
      frame: (paint) => passes.push(paint),
    });

    if (cacheable) this.runs.set(id, { trackId: this.currentTrack, passes, pixels });
    for (const paint of passes) paint(rc);
  }

  private raster(
    ctx: CanvasRenderingContext2D,
    outline: readonly Point2D[],
    margin: number,
    paint: (ctx: CanvasRenderingContext2D) => void,
  ): { paint: Paint; pixels: number } | undefined {
    const matrix = ctx.getTransform();
    const [left, top, width, height] = rasterBounds(outline, margin, matrix, ctx.canvas);
    const { a, d, e, f } = matrix;
    const pixels = width * height;

    if (!(width > 0 && height > 0 && pixels <= this.remaining) || width > 8192 || height > 8192)
      return;

    const surface = createCanvas(width, height);
    if (!surface) return;
    const { canvas, ctx: buffer } = surface;

    buffer.lineCap = ctx.lineCap;
    buffer.lineJoin = ctx.lineJoin;
    buffer.setTransform(a, 0, 0, d, e - left, f - top);
    paint(buffer);
    this.remaining -= pixels;

    // Blit in physical pixels to avoid resampling antialiased edges.
    return {
      pixels,
      paint: ({ ctx: target }) => {
        target.save();
        target.resetTransform();
        target.drawImage(canvas, left, top);
        target.restore();
      },
    };
  }
}
