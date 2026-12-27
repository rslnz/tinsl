import { pointBounds } from "../shared/geometry/points.js";
import { type DecorTrack, isDecorTrack, type Point2D, type WidgetConfig } from "../shared/index.js";

export function pointsKey(pts: readonly Point2D[]): string {
  const n = pts.length;
  if (!n) return "0";
  const a = pts[0] as Point2D;
  const m = pts[n >> 1] as Point2D;
  const b = pts[n - 1] as Point2D;
  return `${n}:${a[0].toFixed(2)},${a[1].toFixed(2)}:${m[0].toFixed(2)},${m[1].toFixed(2)}:${b[0].toFixed(2)},${b[1].toFixed(2)}`;
}

export interface TrackSignature {
  track: DecorTrack;
  frame: string;
  content: string;
}

export function trackSignaturesOf(
  widget: WidgetConfig,
  previous?: ReadonlyMap<string, TrackSignature>,
): Map<string, TrackSignature> {
  const sigs = new Map<string, TrackSignature>();
  const frame = JSON.stringify([widget.pads, widget.referenceSize]);

  for (const track of widget.layers) {
    if (!isDecorTrack(track)) continue;
    const prior = previous?.get(track.id);
    // Editor snapshots replace edited tracks. The frame can change independently.
    const content = prior?.track === track ? prior.content : JSON.stringify(track);
    sigs.set(track.id, { track, frame, content });
  }

  return sigs;
}

export function rasterBounds(
  points: readonly Point2D[],
  margin: number,
  { a: sx, d: sy, e: tx, f: ty }: DOMMatrix,
  canvas: HTMLCanvasElement,
): [number, number, number, number] {
  const { left, top, right, bottom } = pointBounds(points);

  // Canvas shadows are sized in device pixels, independently of the transform.
  const pad = Math.ceil(margin * Math.max(1, sx, sy)) + 2;
  const x = Math.max(0, Math.floor(left * sx + tx) - pad);
  const y = Math.max(0, Math.floor(top * sy + ty) - pad);

  const x2 = Math.min(canvas.width, Math.ceil(right * sx + tx) + pad);
  const y2 = Math.min(canvas.height, Math.ceil(bottom * sy + ty) + pad);
  return [x, y, x2 - x, y2 - y];
}
