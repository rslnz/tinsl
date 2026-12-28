import type { CanvasLayer, WidgetConfig } from "../shared/widget/schema.js";
import { num } from "./math.js";

export function validReference(ref: WidgetConfig["referenceSize"]) {
  return ref && Number.isFinite(ref.w) && Number.isFinite(ref.h) && ref.w > 0 && ref.h > 0
    ? ref
    : undefined;
}

export function widgetScale(
  reference: WidgetConfig["referenceSize"],
  width: number,
  height: number,
): number {
  const ref = validReference(reference);
  if (!ref) return 1;

  const raw = Math.min(width / ref.w, height / ref.h);
  return Number.isFinite(raw) ? Math.max(1e-4, Math.min(1000, raw)) : 1;
}

export function resolvePads(
  pads: readonly number[] | undefined,
  width: number,
  height: number,
): [number, number, number, number] {
  let pt = 0;
  let pr = 0;
  let pb = 0;
  let pl = 0;

  if (Array.isArray(pads) && pads.length === 4) {
    pt = num(pads[0], 0, 0, height);
    pr = num(pads[1], 0, 0, width);
    pb = num(pads[2], 0, 0, height);
    pl = num(pads[3], 0, 0, width);
  }

  if (pl + pr > width - 1) {
    const s = Math.max(0, width - 1) / (pl + pr);
    pl *= s;
    pr *= s;
  }

  if (pt + pb > height - 1) {
    const s = Math.max(0, height - 1) / (pt + pb);
    pt *= s;
    pb *= s;
  }

  return [pt, pr, pb, pl];
}

export function pixelLayerFrame(
  frame: NonNullable<CanvasLayer["pixelFrame"]>,
  { referenceSize, pads }: Pick<WidgetConfig, "referenceSize" | "pads">,
  playbackScale: number,
) {
  // OBS can express a physical frame in logical scene units. Auto and Expand
  // include the effect margins in referenceSize but not in pixelFrame.
  const [top, right, bottom, left] = pads ?? [0, 0, 0, 0];
  const authoredScale = referenceSize
    ? Math.min(
        (frame.width + left + right) / referenceSize.w,
        (frame.height + top + bottom) / referenceSize.h,
      )
    : 1;

  // External frames with mismatched aspect ratios can otherwise make the
  // renderer sample millions of points for a small source.
  const nativeScale = Math.max(authoredScale, frame.width / 16384, frame.height / 16384);

  return {
    width: frame.width / nativeScale,
    height: frame.height / nativeScale,
    scale: nativeScale / playbackScale,
  };
}
