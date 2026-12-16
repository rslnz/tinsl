import { type Box, H, W } from "../scene/scene.js";

export interface Video {
  width: number;
  height: number;
}

function num(value: unknown, fallback = 0) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

type Transform = Record<string, unknown>;

export function dimensions(t: Transform): [number, number] {
  const x = Math.max(0, 1 - (num(t.cropLeft) + num(t.cropRight)) / (num(t.sourceWidth) || 1));
  const y = Math.max(0, 1 - (num(t.cropTop) + num(t.cropBottom)) / (num(t.sourceHeight) || 1));
  const w = Math.abs(num(t.width)) * x;
  const h = Math.abs(num(t.height)) * y;

  const bw = num(t.boundsWidth),
    bh = num(t.boundsHeight);

  if (!w || !h || !bw || !bh || !t.boundsType || t.boundsType === "OBS_BOUNDS_NONE") return [w, h];
  if (t.boundsType === "OBS_BOUNDS_STRETCH" || t.cropToBounds === true) return [bw, bh];

  const scales: Record<string, number> = {
    OBS_BOUNDS_SCALE_INNER: Math.min(bw / w, bh / h),
    OBS_BOUNDS_SCALE_OUTER: Math.max(bw / w, bh / h),
    OBS_BOUNDS_SCALE_TO_WIDTH: bw / w,
    OBS_BOUNDS_SCALE_TO_HEIGHT: bh / h,
    OBS_BOUNDS_MAX_ONLY: Math.min(1, bw / w, bh / h),
  };

  const scale = scales[String(t.boundsType)] ?? 1;

  return [w * scale, h * scale];
}

function origin(mask: number, start: number, end: number, size: number) {
  return mask & start ? 0 : mask & end ? size : size / 2;
}

export function sourceBox(t: Record<string, unknown>, video: Video): Box | undefined {
  const [w, h] = dimensions(t);
  if (!w || !h) return;

  const align = num(t.alignment, 5);
  const bounded = t.boundsType && t.boundsType !== "OBS_BOUNDS_NONE";
  const bw = bounded ? num(t.boundsWidth) || w : w,
    bh = bounded ? num(t.boundsHeight) || h : h;

  const inside = num(t.boundsAlignment);
  const x = origin(align, 1, 2, bw) - origin(inside, 1, 2, bw - w);
  const y = origin(align, 4, 8, bh) - origin(inside, 4, 8, bh - h);

  const a = (num(t.rotation) * Math.PI) / 180;

  const xs: number[] = [],
    ys: number[] = [];

  for (const dx of [-x, w - x])
    for (const dy of [-y, h - y]) {
      xs.push(num(t.positionX) + (dx * Math.cos(a) - dy * Math.sin(a)));
      ys.push(num(t.positionY) + (dx * Math.sin(a) + dy * Math.cos(a)));
    }

  const left = Math.min(...xs),
    top = Math.min(...ys);

  return [
    (left * W) / video.width,
    (top * H) / video.height,
    ((Math.max(...xs) - left) * W) / video.width,
    ((Math.max(...ys) - top) * H) / video.height,
  ];
}
