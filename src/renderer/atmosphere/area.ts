import type { AtmosphereLayer, Point2D } from "../../shared/widget/schema.js";

// Filters and skew can move visible pixels past an axis-aligned clip margin.
export function clipScale(
  ctx: CanvasRenderingContext2D,
  transform?: DOMMatrixReadOnly,
): number | undefined {
  if (
    ctx.globalCompositeOperation !== "source-over" ||
    ctx.filter !== "none" ||
    ctx.shadowBlur ||
    ctx.shadowOffsetX ||
    ctx.shadowOffsetY
  )
    return;

  const { a, b, c, d } = transform ?? ctx.getTransform();
  return a > 0 && a === d && !b && !c ? a : undefined;
}

const FRAME_CLIP = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
] as const;

export function isFrameClip(path?: readonly Point2D[]): boolean {
  if (!path?.length) return true;

  return (
    path.length === FRAME_CLIP.length &&
    path.every(([x, y], i) => x === FRAME_CLIP[i]?.[0] && y === FRAME_CLIP[i]?.[1])
  );
}

const areas = new WeakMap<
  AtmosphereLayer,
  {
    left: number;
    top: number;
    width: number;
    height: number;
    outerWidth: number;
    outerHeight: number;
    area: ReturnType<typeof computeArea>;
  }
>();

export function atmosphereArea(
  layer: AtmosphereLayer,
  left: number,
  top: number,
  width: number,
  height: number,
  outerWidth: number,
  outerHeight: number,
) {
  const cached = areas.get(layer);
  if (
    cached &&
    cached.left === left &&
    cached.top === top &&
    cached.width === width &&
    cached.height === height &&
    cached.outerWidth === outerWidth &&
    cached.outerHeight === outerHeight
  )
    return cached.area;

  const area = computeArea(layer, left, top, width, height, outerWidth, outerHeight);
  areas.set(layer, { left, top, width, height, outerWidth, outerHeight, area });
  return area;
}

// Keep the simulation and its normalized masks in the same frame when insets extend into padding.
function computeArea(
  layer: AtmosphereLayer,
  left: number,
  top: number,
  width: number,
  height: number,
  outerWidth: number,
  outerHeight: number,
) {
  let x = 0,
    y = 0,
    right = width,
    bottom = height;
  for (const [u, v] of layer.clipPath ?? []) {
    x = Math.min(x, Math.max(-left, u * width));
    y = Math.min(y, Math.max(-top, v * height));
    right = Math.max(right, Math.min(outerWidth - left, u * width));
    bottom = Math.max(bottom, Math.min(outerHeight - top, v * height));
  }

  if (!x && !y && right === width && bottom === height) return { layer, x, y, width, height };
  const convert = ([u, v]: Point2D): Point2D => [
    (u * width - x) / (right - x),
    (v * height - y) / (bottom - y),
  ];
  return {
    x,
    y,
    width: right - x,
    height: bottom - y,
    layer: {
      ...layer,
      clipPath: layer.clipPath?.map(convert),
      cutouts: layer.cutouts?.map((c) => ({ ...c, points: c.points.map(convert) })),
    },
  };
}
