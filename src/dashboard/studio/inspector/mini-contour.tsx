import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { bounds, H, W } from "../../../shared/scene/scene.js";
import type { Point2D } from "../../../shared/widget/schema.js";
import type { ZoneEditor } from "../canvas/zone-editor.js";

export function polylineD(pts: Point2D[], closed = false) {
  return (
    pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ") +
    (closed ? " Z" : "")
  );
}

export function mapGeometry(path: Point2D[], closed: boolean, size: Video) {
  if (!path.length) return null;

  const scaleX = size.width / W;
  const scaleY = size.height / H;
  const toPx = ([x, y]: Point2D): Point2D => [x * scaleX, y * scaleY];
  const pxPath = path.map(toPx);

  const [bx, by, bw, bh] = bounds(pxPath);
  const boxW = Math.max(bw, 1);
  const boxH = Math.max(bh, 1);
  const vbX = bw > 0 ? bx : bx - 0.5;
  const vbY = bh > 0 ? by : by - 0.5;

  const ratio = Math.max(0.5, Math.min(4, boxW / boxH));
  const sx = (ratio * boxH) / boxW;

  const pct = ([x, y]: Point2D) => ({
    left: `${bw > 0 ? ((x - bx) / boxW) * 100 : 50}%`,
    top: `${bh > 0 ? ((y - by) / boxH) * 100 : 50}%`,
  });

  return {
    toPx,
    pct,
    vbX,
    vbY,
    boxW,
    boxH,
    cx: bx + bw / 2,
    cy: by + bh / 2,
    ratio,
    sx,
    d: polylineD(pxPath, closed),
  };
}

export function miniPaths(model: ZoneEditor, size: Video) {
  const geometry = mapGeometry(model.path, model.closed, size);
  if (!geometry || !model.metric.total) return null;

  const { toPx, vbX, vbY, boxW, boxH, d } = geometry;
  const pad = Math.max(boxW, boxH) * 0.16;
  const viewBox = [vbX - pad, vbY - pad, boxW + pad * 2, boxH + pad * 2].join(" ");

  const segments = model.rows.map((_, index) => ({
    index,
    hidden: model.hidden(index),
    d: model
      .visible(index)
      .map((piece) => polylineD(piece.map(toPx)))
      .join(" "),
  }));

  return { d, viewBox, segments, hasHidden: segments.some((segment) => segment.hidden) };
}

export type MiniPaths = ReturnType<typeof miniPaths>;

export function MiniContour({
  paths,
  selected = [],
  className,
}: {
  paths: MiniPaths;
  selected?: readonly number[];
  className?: string;
}) {
  if (!paths) return null;

  const { d, viewBox, segments, hasHidden } = paths;
  const allActive = !selected.length && !hasHidden;
  const highlighted = selected.length ? selected.flatMap((i) => segments[i] ?? []) : segments;

  return (
    <svg
      className={className}
      width={24}
      height={18}
      viewBox={viewBox}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      fill="none"
      strokeWidth={1.75}
      strokeLinejoin="round"
    >
      <path
        d={d}
        stroke={allActive ? "var(--accent)" : "var(--text-3)"}
        strokeOpacity={allActive ? 1 : 0.55}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      {!allActive &&
        highlighted.map((segment) => (
          <path
            key={segment.index}
            d={segment.d}
            stroke="var(--accent)"
            strokeOpacity={segment.hidden ? 0.45 : 1}
            strokeLinecap="butt"
            vectorEffect="non-scaling-stroke"
          />
        ))}
    </svg>
  );
}
