import { useEffect, useRef } from "react";
import type { WidgetConfig } from "../shared/index.js";
import type { ImageMap } from "./animated-image.js";
import { drawWidget, isWidgetAnimated } from "./draw-widget.js";
import { createRenderCache, type RenderCache } from "./math.js";

export interface WidgetCanvasProps {
  widget?: WidgetConfig;
  images?: ImageMap;
  paused?: boolean;
  width?: number;
  height?: number;
  className?: string;
}

export function WidgetCanvas({
  widget,
  images,
  paused = false,
  width,
  height,
  className,
}: WidgetCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cacheRef = useRef<RenderCache | null>(null);
  const timeRef = useRef<number>(0);

  if (!cacheRef.current) {
    cacheRef.current = createRenderCache();
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !widget) return;

    const activeWidget = widget;
    const activeImages = images ?? {};
    const cache = cacheRef.current ?? createRenderCache();
    let rafId = 0;
    let lastTickMs = performance.now();

    const render = (now: number) => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const logicalW = width ?? Math.max(1, Math.round(canvas.clientWidth));
      const logicalH = height ?? Math.max(1, Math.round(canvas.clientHeight));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.max(1, Math.round(logicalW * dpr));
      const targetH = Math.max(1, Math.round(logicalH * dpr));

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      if (!paused) {
        const dt = Math.min(0.1, Math.max(0, (now - lastTickMs) / 1000));
        timeRef.current += dt;
      }

      lastTickMs = now;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, logicalW, logicalH);
      drawWidget(ctx, activeWidget, logicalW, logicalH, timeRef.current, activeImages, cache);
    };

    const animated = !paused && isWidgetAnimated(activeWidget, activeImages);
    const tick = (now: number) => {
      render(now);
      if (animated) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const obs = new ResizeObserver(() => {
      render(performance.now());
    });
    obs.observe(canvas);

    render(performance.now());
    if (animated) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      obs.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, [widget, images, paused, width, height]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ display: "block", width: "100%", height: "100%", background: "transparent" }}
    />
  );
}
