import { useEffect, useRef } from "react";
import type { WidgetConfig } from "../shared/index.js";
import { drawWidget, isWidgetAnimated } from "./draw-widget.js";
import type { ImageMap } from "./images/animated-image.js";
import { canvasPixelRatio, createRenderCache } from "./math.js";

interface WidgetCanvasProps {
  widget: WidgetConfig;
  images: ImageMap;
  maxResolution?: number;
}

function widgetScale(widget: WidgetConfig, width: number, height: number): number {
  const ref = widget.referenceSize;
  return ref && Number.isFinite(ref.w) && Number.isFinite(ref.h) && ref.w > 0 && ref.h > 0
    ? Math.min(width / ref.w, height / ref.h)
    : 1;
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

  function render(now: number) {
    if (!active) return;
    elapsed += Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.scale(scale, scale);
    drawWidget(ctx, active.widget, width / scale, height / scale, elapsed, active.images, cache);
  }

  function tick(now: number) {
    render(now);
    frame = animated ? requestAnimationFrame(tick) : 0;
  }

  function resize() {
    if (!active) return;
    const { canvas } = ctx;
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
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

  const stop = watchSize(ctx.canvas, () => {
    if (active && resize()) sync(active);
  });

  function sync(next: WidgetCanvasProps) {
    // Cached bulb sprites retain the source image or a decoded animation frame.
    const previous = active?.images;
    if (
      previous &&
      previous !== next.images &&
      Object.keys(previous).some((id) => previous[id] !== next.images[id])
    )
      cache.imgBulbs.clear();

    const measure = !active || active.maxResolution !== next.maxResolution;
    active = next;
    if (measure) resize();
    scale = widgetScale(next.widget, width, height);
    animated = isWidgetAnimated(next.widget, next.images);
    if (!animated && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }

    last = performance.now();
    render(last);
    if (animated && !frame) frame = requestAnimationFrame(tick);
  }

  return {
    sync,
    dispose() {
      stop();
      cache.textures.clear();
      cache.masks.clear();
      cache.fog.clear();
      cache.grain.clear();
      cache.atmo.clear();
      cache.particleBuffer = undefined;
      cache.composites.clear();
      cancelAnimationFrame(frame);
    },
  };
}

export function WidgetCanvas({ widget, images, maxResolution = Infinity }: WidgetCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const current = useRef<ReturnType<typeof player>>(undefined);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;

    const instance = player(ctx);
    current.current = instance;
    return () => {
      current.current = undefined;
      instance.dispose();
    };
  }, []);

  useEffect(() => {
    current.current?.sync({ widget, images, maxResolution });
  }, [widget, images, maxResolution]);

  return (
    <canvas
      ref={canvasRef}
      style={{ display: "block", width: "100%", height: "100%", background: "transparent" }}
    />
  );
}
