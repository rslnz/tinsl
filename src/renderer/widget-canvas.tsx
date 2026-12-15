import { useEffect, useRef } from "react";
import type { WidgetConfig } from "../shared/index.js";
import type { ImageMap } from "./animated-image.js";
import { canvasPixelRatio } from "./canvas-size.js";
import { drawWidget, isWidgetAnimated } from "./draw-widget.js";
import { createRenderCache, type RenderCache } from "./math.js";

export interface WidgetCanvasProps {
  widget?: WidgetConfig;
  images?: ImageMap;
  paused?: boolean;
  width?: number;
  height?: number;
  className?: string;
  maxResolution?: number;
}

function widgetScale(widget: WidgetConfig, width: number, height: number): number {
  const ref = widget.type === "canvas" ? widget.referenceSize : undefined;

  return ref && Number.isFinite(ref.w) && Number.isFinite(ref.h) && ref.w > 0 && ref.h > 0
    ? Math.min(width / ref.w, height / ref.h)
    : 1;
}

export function WidgetCanvas({
  widget,
  images,
  paused = false,
  width,
  height,
  className,
  maxResolution = Infinity,
}: WidgetCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cacheRef = useRef<RenderCache | null>(null);
  const timeRef = useRef<number>(0);
  const stateRef = useRef({ widget, images: images ?? {}, paused });
  const syncRef = useRef<
    | ((nextWidget: WidgetConfig | undefined, nextImages: ImageMap, nextPaused: boolean) => void)
    | null
  >(null);

  if (!cacheRef.current) {
    cacheRef.current = createRenderCache();
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const cache = cacheRef.current ?? createRenderCache();
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let animated = false;
    let lastTickMs = performance.now();
    let logicalW = 0;
    let logicalH = 0;
    let scale = 1;
    let dpr = 1;

    const stopRaf = () => {
      if (!rafId) return;
      cancelAnimationFrame(rafId);
      rafId = 0;
    };

    const render = (now: number) => {
      const { widget: activeWidget, images: activeImages, paused: isPaused } = stateRef.current;
      if (!activeWidget || !logicalW || !logicalH) return;

      if (!isPaused) {
        const dt = Math.min(0.1, Math.max(0, (now - lastTickMs) / 1000));
        timeRef.current += dt;
      }

      lastTickMs = now;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, logicalW, logicalH);

      ctx.scale(scale, scale);

      drawWidget(
        ctx,
        activeWidget,
        logicalW / scale,
        logicalH / scale,
        timeRef.current,
        activeImages,
        cache,
      );
    };

    const tick = (now: number) => {
      rafId = 0;
      render(now);

      if (animated) rafId = requestAnimationFrame(tick);
    };

    const sync = (
      nextWidget: WidgetConfig | undefined,
      nextImages: ImageMap,
      nextPaused: boolean,
    ) => {
      stateRef.current = { widget: nextWidget, images: nextImages, paused: nextPaused };
      if (!nextWidget) {
        animated = false;
        stopRaf();
        return;
      }

      scale = widgetScale(nextWidget, logicalW || 1, logicalH || 1);
      animated = !nextPaused && isWidgetAnimated(nextWidget, nextImages);
      if (!animated) stopRaf();

      lastTickMs = performance.now();
      render(lastTickMs);
      if (animated && !rafId) rafId = requestAnimationFrame(tick);
    };

    const resize = () => {
      const w = Math.max(1, width ?? canvas.clientWidth);
      const h = Math.max(1, height ?? canvas.clientHeight);
      const ratio = Math.min(canvasPixelRatio(window), maxResolution / Math.max(w, h));
      if (w === logicalW && h === logicalH && ratio === dpr) return;

      logicalW = w;
      logicalH = h;
      dpr = ratio;
      const targetW = Math.max(1, Math.round(w * dpr));
      const targetH = Math.max(1, Math.round(h * dpr));

      if (canvas.width !== targetW) canvas.width = targetW;
      if (canvas.height !== targetH) canvas.height = targetH;

      const cur = stateRef.current;
      sync(cur.widget, cur.images, cur.paused);
    };

    syncRef.current = sync;
    const obs = new ResizeObserver(resize);
    obs.observe(canvas);
    window.addEventListener("resize", resize);
    resize();

    return () => {
      syncRef.current = null;
      window.removeEventListener("resize", resize);
      obs.disconnect();
      stopRaf();
    };
  }, [width, height, maxResolution]);

  useEffect(() => {
    syncRef.current?.(widget, images ?? {}, paused);
  }, [widget, images, paused]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ display: "block", width: "100%", height: "100%", background: "transparent" }}
    />
  );
}
