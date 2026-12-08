import type { WidgetParams } from "@tinsl/shared";
import { useEffect, useRef } from "react";

interface WidgetCanvasProps {
  params: WidgetParams;
}

function drawFrame(canvas: HTMLCanvasElement, params: WidgetParams): void {
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    return;
  }

  const dpr = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;

  canvas.width = Math.max(1, Math.floor(width * dpr));
  canvas.height = Math.max(1, Math.floor(height * dpr));

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const padding = 24;
  const boxWidth = Math.min(320, Math.max(120, width - padding * 2));
  const boxHeight = 64;
  const x = (width - boxWidth) / 2;
  const y = (height - boxHeight) / 2;

  ctx.fillStyle = "rgba(14, 16, 22, 0.84)";
  ctx.strokeStyle = params.accentColor;
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.roundRect(x, y, boxWidth, boxHeight, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#f4f6fb";
  ctx.font = "600 18px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(params.label, width / 2, height / 2);
}

export function WidgetCanvas({ params }: WidgetCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    let frameId = 0;

    const scheduleDraw = () => {
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(() => drawFrame(canvas, params));
    };

    const observer = new ResizeObserver(scheduleDraw);
    observer.observe(canvas);
    scheduleDraw();

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frameId);
    };
  }, [params]);

  return (
    <canvas
      ref={canvasRef}
      style={{ display: "block", width: "100%", height: "100%", background: "transparent" }}
    />
  );
}
