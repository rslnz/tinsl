import { useLayoutEffect, useRef } from "react";
import type { WidgetConfig } from "../shared/index.js";
import { drawWidget, isWidgetAnimated } from "./draw-widget.js";
import type { ImageMap } from "./images/animated-image.js";
import { canvasPixelRatio } from "./math.js";
import { createRenderCache, disposeRenderCache } from "./render-cache.js";

interface WidgetCanvasProps {
  widget: WidgetConfig;
  images: ImageMap;
  maxResolution?: number;
  fixedResolution?: boolean;
}

function validReference(widget: WidgetConfig): { w: number; h: number } | undefined {
  const ref = widget.referenceSize;
  return ref && Number.isFinite(ref.w) && Number.isFinite(ref.h) && ref.w > 0 && ref.h > 0
    ? ref
    : undefined;
}

function widgetScale(widget: WidgetConfig, width: number, height: number): number {
  const ref = validReference(widget);
  if (!ref) return 1;
  const raw = Math.min(width / ref.w, height / ref.h);
  return Number.isFinite(raw) ? Math.max(1e-4, Math.min(1000, raw)) : 1;
}

function imagesChanged(prev: ImageMap, next: ImageMap): boolean {
  const prevKeys = Object.keys(prev);
  const nextKeys = Object.keys(next);
  if (prevKeys.length !== nextKeys.length) return true;
  return prevKeys.some((id) => prev[id] !== next[id]);
}

function logicalSize(active: WidgetCanvasProps, canvas: HTMLCanvasElement): [number, number] {
  const ref = active.fixedResolution ? validReference(active.widget) : undefined;
  return ref ? [ref.w, ref.h] : [Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight)];
}

function needsResize(prev: WidgetCanvasProps | undefined, next: WidgetCanvasProps): boolean {
  if (!prev) return true;
  if (prev.maxResolution !== next.maxResolution || prev.fixedResolution !== next.fixedResolution)
    return true;
  if (!next.fixedResolution) return false;
  const a = prev.widget.referenceSize;
  const b = next.widget.referenceSize;
  return a?.w !== b?.w || a?.h !== b?.h;
}

function watchSize(canvas: HTMLCanvasElement, resize: () => void) {
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  window.addEventListener("resize", resize);
  return () => {
    window.removeEventListener("resize", resize);
    observer.disconnect();
  };
}

function player(ctx: CanvasRenderingContext2D) {
  const cache = createRenderCache();
  let frame = 0;
  let elapsed = 0;
  let last = performance.now();
  let active: WidgetCanvasProps | undefined;
  let width = 0,
    height = 0,
    dpr = 0,
    scale = 1;
  let animated = false;
  let suspended = !ctx.canvas.getClientRects().length;

  function render(now: number) {
    if (!active || suspended) return;
    elapsed += Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    ctx.resetTransform();
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    drawWidget(ctx, active.widget, width / scale, height / scale, elapsed, active.images, cache);
  }

  function tick(now: number) {
    render(now);
    frame = animated ? requestAnimationFrame(tick) : 0;
  }

  function resize() {
    if (!active || suspended) return;
    const { canvas } = ctx;
    const [w, h] = logicalSize(active, canvas);
    const limit = active.maxResolution ?? Infinity;
    const ratio = Math.min(canvasPixelRatio(window), limit / Math.max(w, h));
    if (width === w && height === h && dpr === ratio) return;

    width = w;
    height = h;
    dpr = ratio;
    const targetW = Math.max(1, Math.round(w * dpr));
    const targetH = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;
    return true;
  }

  function pause() {
    cancelAnimationFrame(frame);
    frame = 0;
    animated = false;
  }

  const stop = watchSize(ctx.canvas, () => {
    if (!active) return;
    const resume = suspended;
    suspended = !ctx.canvas.getClientRects().length;
    if (suspended) return pause();
    if (resize() || resume) sync(active);
  });

  function sync(next: WidgetCanvasProps) {
    // Cached bulb sprites retain the source image or a decoded animation frame.
    const previous = active?.images;
    if (previous && previous !== next.images && imagesChanged(previous, next.images)) {
      cache.imgBulbs.clear();
      cache.effects.clearStamps();
    }

    const measure = needsResize(active, next);
    active = next;
    if (suspended) return;
    if (measure) resize();
    scale = widgetScale(next.widget, width, height);
    const running = animated;
    animated = isWidgetAnimated(next.widget, next.images);
    if (!animated && frame) pause();

    const now = performance.now();
    if (!running) last = now;
    render(now);
    if (animated && !frame) frame = requestAnimationFrame(tick);
  }

  return {
    sync,
    dispose() {
      stop();
      disposeRenderCache(cache);
      pause();
      active = undefined;
    },
  };
}

export function WidgetCanvas({
  widget,
  images,
  maxResolution = Infinity,
  fixedResolution = false,
}: WidgetCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const current = useRef<ReturnType<typeof player>>(undefined);

  useLayoutEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;

    const instance = player(ctx);
    current.current = instance;
    return () => {
      current.current = undefined;
      instance.dispose();
    };
  }, []);

  useLayoutEffect(() => {
    current.current?.sync({ widget, images, maxResolution, fixedResolution });
  }, [widget, images, maxResolution, fixedResolution]);

  return (
    <canvas
      ref={canvasRef}
      style={{ display: "block", width: "100%", height: "100%", background: "transparent" }}
    />
  );
}
