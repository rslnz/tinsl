import { useMemo, useState } from "react";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { bounds, closedPath, H, type Placement, pathOf, W } from "../../../shared/scene/scene.js";
import type { Point2D } from "../../../shared/widget/schema.js";
import { multiSelect } from "../../frame-selection.js";
import s from "./contour-map.module.css";

interface ZoneSegment {
  pieces: Point2D[][];
  active: boolean;
  hidden?: boolean;
  label: string;
  onSelect?: (shift: boolean) => void;
}

interface DividerMarker {
  key: number;
  pos: Point2D;
  active?: boolean;
  hovered?: boolean;
}

interface Props {
  item: Placement;
  size: Video;
  points?: {
    coords: Point2D[];
    selected?: number[];
    highlighted?: number[];
    hovered?: number;
    onSelect?: (index: number, multi: boolean) => void;
  };
  zones?: ZoneSegment[];
  dividers?: DividerMarker[];
  showDirection?: boolean;
}

function midpointTangent(pieces: Point2D[][], sx: number): { pos: Point2D; angle: number } | null {
  const total = pieceLength(pieces);
  if (total < 1e-3) return null;

  let remain = total / 2;
  for (const pts of pieces) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      if (!a || !b) continue;

      const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (seg < 1e-6) continue;
      if (remain <= seg) {
        const t = remain / seg;
        const pos: Point2D = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        const angle = (Math.atan2(b[1] - a[1], (b[0] - a[0]) * sx) * 180) / Math.PI;
        return { pos, angle };
      }

      remain -= seg;
    }
  }

  return null;
}

function outwardOffset([x, y]: Point2D, cx: number, cy: number, distance: number) {
  const dx = x - cx;
  const dy = y - cy;
  const len = Math.hypot(dx, dy);
  if (len < 1e-3) return { ox: 0, oy: -distance };

  return { ox: (dx / len) * distance, oy: (dy / len) * distance };
}

function polylineD(pts: Point2D[], closed = false) {
  return (
    pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ") +
    (closed ? " Z" : "")
  );
}

function pieceLength(pieces: Point2D[][]) {
  let len = 0;
  for (const pts of pieces) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      if (a && b) len += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
  }

  return len;
}

function mapGeometry(item: Placement, size: Video) {
  const path = pathOf(item);
  if (!path.length) return null;

  const closed = closedPath(item);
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
  return {
    toPx,
    bx,
    by,
    vbX,
    vbY,
    bw,
    bh,
    boxW,
    boxH,
    cx: bx + bw / 2,
    cy: by + bh / 2,
    ratio,
    sx,
    d: polylineD(pxPath, closed),
  };
}

export function ContourMap({ item, size, points, zones, dividers, showDirection = true }: Props) {
  const [hoveredZone, setHoveredZone] = useState<number | null>(null);
  const geometry = useMemo(() => mapGeometry(item, size), [item, size]);

  const sortedZones = useMemo(() => {
    if (!zones || !geometry) return null;
    const threshold = Math.max(geometry.boxW, geometry.boxH) * 0.08;
    return zones
      .map((z, i) => {
        const pxPieces = z.pieces.map((p) => p.map(geometry.toPx));
        return {
          i,
          z,
          len: pieceLength(z.pieces),
          segD: pxPieces.map((p) => polylineD(p)).join(" "),
          isShort: pieceLength(pxPieces) < threshold,
        };
      })
      .sort((a, b) => Number(a.z.active) - Number(b.z.active) || b.len - a.len);
  }, [zones, geometry]);

  if (!geometry) return null;

  const { toPx, bx, by, vbX, vbY, bw, bh, boxW, boxH, cx, cy, ratio, sx, d } = geometry;
  const compact = (points?.coords.length ?? 0) > 8;

  const activeZone = showDirection ? zones?.find((z) => z.active) : undefined;
  const activePxPieces = activeZone?.pieces.map((p) => p.map(toPx));
  const direction =
    activePxPieces && pieceLength(activePxPieces) >= Math.max(boxW, boxH) * 0.08
      ? midpointTangent(activePxPieces, sx)
      : null;

  const pct = ([x, y]: Point2D) => ({
    left: `${bw > 0 ? ((x - bx) / boxW) * 100 : 50}%`,
    top: `${bh > 0 ? ((y - by) / boxH) * 100 : 50}%`,
  });

  return (
    <div className={s.wrap}>
      <div className={s.frame} style={{ aspectRatio: String(ratio) }}>
        <svg
          className={s.svg}
          viewBox={`${vbX} ${vbY} ${boxW} ${boxH}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {!sortedZones && <path d={d} className={s.path} />}
          {sortedZones?.map(({ i, z, segD, isShort }) => (
            <g key={i}>
              <path
                d={segD}
                className={s.zonePath}
                data-active={z.active}
                data-hovered={hoveredZone === i}
                data-hidden={z.hidden}
              />
              {z.onSelect && (
                <path
                  d={segD}
                  className={s.zoneHitPath}
                  data-short={isShort}
                  onPointerEnter={() => setHoveredZone(i)}
                  onPointerLeave={() => setHoveredZone(null)}
                  onPointerDown={(e) => {
                    if (e.button === 0) z.onSelect?.(multiSelect(e));
                  }}
                >
                  <title>{z.label}</title>
                </path>
              )}
            </g>
          ))}
        </svg>

        {direction && (
          <svg
            className={s.directionArrow}
            width="10"
            height="10"
            viewBox="0 0 10 10"
            aria-hidden="true"
            style={{
              ...pct(direction.pos),
              transform: `translate(-50%, -50%) rotate(${direction.angle.toFixed(1)}deg)`,
            }}
          >
            <path d="M2.5 1.5 L8 5 L2.5 8.5 Z" />
          </svg>
        )}

        {dividers?.map((divider) => (
          <span
            key={divider.key}
            className={s.dividerDot}
            data-active={divider.active || undefined}
            data-hovered={divider.hovered || undefined}
            style={pct(toPx(divider.pos))}
            aria-hidden="true"
          />
        ))}

        {points &&
          Array.from(points.coords.entries(), ([i, pt]) => {
            const px = toPx(pt);
            const pos = pct(px);
            const active = points.selected?.includes(i) ?? false;

            if (!points.onSelect) {
              const isHovered = points.hovered === i;
              const isPinned = points.highlighted?.includes(i) ?? false;
              if (compact && !isHovered && !isPinned) return null;
              const { ox, oy } = outwardOffset(px, cx, cy, 13);
              return (
                <span
                  key={i}
                  className={s.pointLabel}
                  data-pinned={isPinned}
                  data-hovered={isHovered}
                  style={{
                    ...pos,
                    transform: `translate(calc(-50% + ${ox.toFixed(1)}px), calc(-50% + ${oy.toFixed(1)}px))`,
                  }}
                >
                  {i + 1}
                </span>
              );
            }

            const isHovered = points.hovered === i;
            return (
              <button
                key={i}
                type="button"
                className={s.point}
                data-active={active}
                data-hovered={isHovered}
                data-compact={compact}
                style={pos}
                aria-label={`Select point ${i + 1}`}
                aria-pressed={active}
                title={`Point ${i + 1}`}
                onClick={(e) => points.onSelect?.(i, multiSelect(e))}
              >
                <span>{i + 1}</span>
              </button>
            );
          })}
      </div>
    </div>
  );
}
