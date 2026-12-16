import type { Video } from "../../../shared/geometry/obs-geometry.js";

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
