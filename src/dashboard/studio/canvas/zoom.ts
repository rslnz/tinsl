import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { isRecord } from "../../../shared/widget/schema.js";

export type Zoom = number | "fit";

export interface WidgetView {
  zoom: Zoom;
  x: number;
  y: number;
}

export function initialView(): WidgetView {
  return { zoom: "fit", x: 0, y: 0 };
}

const steps = [0.01, 0.025, 0.05, 0.1, 0.125, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

const descending = [...steps].reverse();

export function zoomStep(current: number, direction: number): number {
  if (direction > 0) return steps.find((value) => value > current + 0.0001) ?? current;
  return descending.find((value) => value < current - 0.0001) ?? current;
}

export function gestureScale(current: number, pixels: number): number {
  const delta = Math.max(-40, Math.min(40, pixels));
  const next = current * Math.exp(-delta / 193);

  return Math.min(4, Math.max(Math.min(current, 0.01), next));
}

export function fitScale(frame: Video, available: Video) {
  return Math.min(1, available.width / frame.width, available.height / frame.height);
}

export function readView(
  raw: string | undefined,
  key: string,
): (WidgetView & Video & { scale: number }) | undefined {
  if (!raw) return;
  try {
    const saved: unknown = JSON.parse(raw);
    if (!isRecord(saved) || saved.key !== key) return;
    const { zoom, x, y, scale, width, height } = saved;
    if (zoom !== "fit" && !(typeof zoom === "number" && zoom > 0 && zoom <= 4)) return;
    if (
      typeof scale !== "number" ||
      !(scale > 0 && scale <= (zoom === "fit" ? 1 : 4)) ||
      typeof width !== "number" ||
      typeof height !== "number" ||
      width <= 0 ||
      height <= 0
    )
      return;
    if (
      typeof x !== "number" ||
      typeof y !== "number" ||
      ![x, y, width, height].every((n) => Number.isFinite(n) && n >= 0)
    )
      return;
    return { zoom, x, y, scale, width, height };
  } catch {
    return;
  }
}
