import type { WidgetConfig, WidgetParams } from "@tinsl/shared";
import { useEffect, useRef } from "react";
import type { ImageMap } from "./animated-image.js";
import { drawWidget, isWidgetAnimated } from "./draw-widget.js";
import { createRenderCache, type RenderCache } from "./math.js";

export interface WidgetCanvasProps {
  widget?: WidgetConfig;
  params?: WidgetParams;
  images?: ImageMap;
  paused?: boolean;
  width?: number;
  height?: number;
  fps?: number;
  className?: string;
}

function drawLegacyParams(canvas: HTMLCanvasElement, params: WidgetParams): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  canvas.width = Math.max(1, Math.floor(width * dpr));
  canvas.height = Math.max(1, Math.floor(height * dpr));

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "rgba(14, 16, 22, 0.84)";
  ctx.strokeStyle = params.accentColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect((width - 280) / 2, (height - 64) / 2, 280, 64, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#f4f6fb";
  ctx.font = "600 18px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(params.label, width / 2, height / 2);
}

export function WidgetCanvas({
  widget,
  params,
  images,
  paused = false,
  width,
  height,
  fps = 30,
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
    if (!canvas) return;

    if (!widget && params) {
      let frameId = 0;
      const schedule = () => {
        cancelAnimationFrame(frameId);
        frameId = requestAnimationFrame(() => drawLegacyParams(canvas, params));
      };
      const obs = new ResizeObserver(schedule);
      obs.observe(canvas);
      schedule();
      return () => {
        obs.disconnect();
        cancelAnimationFrame(frameId);
      };
    }

    if (!widget) return;

    const activeWidget = widget;
    const activeImages = images ?? {};
    const cache = cacheRef.current ?? createRenderCache();
    const minFrameMs = 1000 / Math.max(1, fps);
    let rafId = 0;
    let lastDrawMs = 0;
    let lastTickMs = performance.now();

    const render = (now: number) => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const logicalW = width ?? Math.max(1, Math.round(canvas.clientWidth));
      const logicalH = height ?? Math.max(1, Math.round(canvas.clientHeight));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.max(1, Math.floor(logicalW * dpr));
      const targetH = Math.max(1, Math.floor(logicalH * dpr));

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
      if (now - lastDrawMs >= minFrameMs - 1) {
        lastDrawMs = now;
        render(now);
      }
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
  }, [widget, params, images, paused, width, height, fps]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ display: "block", width: "100%", height: "100%", background: "transparent" }}
    />
  );
}
