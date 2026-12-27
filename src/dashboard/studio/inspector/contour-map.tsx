import { type ReactNode, useMemo, useState } from "react";
import { curveLength } from "../../../shared/geometry/geometry.js";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { closedPath, type Placement, pathOf } from "../../../shared/scene/scene.js";
import type { Point2D } from "../../../shared/widget/schema.js";
import { multiSelect } from "../../frame-selection.js";
import { loadCardOpen, saveCardOpen } from "../../state/ui-prefs.js";
import { IconChevronRight } from "../../ui/icons.js";
import { useSheet } from "../../ui/use-sheet.js";
import s from "./contour-map.module.css";
import css from "./inspector.module.css";
import { mapGeometry, polylineD } from "./mini-contour.js";

interface ZoneSegment {
  pieces: Point2D[][];
  active: boolean;
  hovered?: boolean;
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

function pieceLength(pieces: Point2D[][]) {
  return pieces.reduce((sum, points) => sum + curveLength(points), 0);
}

interface MapPointProps {
  points: NonNullable<Props["points"]>;
  geometry: NonNullable<ReturnType<typeof mapGeometry>>;
  compact: boolean;
}

function PointLabels({ points, geometry, compact }: MapPointProps) {
  const { cx, cy, pct, toPx } = geometry;
  const highlighted = new Set(points.highlighted);

  return Array.from(points.coords.entries(), ([i, pt]) => {
    const isPinned = highlighted.has(i);
    const isHovered = points.hovered === i;
    if (compact && !isHovered && !isPinned) return null;

    const px = toPx(pt);
    const { ox, oy } = outwardOffset(px, cx, cy, 13);

    return (
      <span
        key={i}
        className={s.pointLabel}
        data-pinned={isPinned}
        data-hovered={isHovered}
        style={{
          ...pct(px),
          transform: `translate(calc(-50% + ${ox.toFixed(1)}px), calc(-50% + ${oy.toFixed(1)}px))`,
        }}
      >
        {i + 1}
      </span>
    );
  });
}

function MapPoints({ points, geometry, compact }: MapPointProps) {
  if (!points.onSelect) {
    return <PointLabels points={points} geometry={geometry} compact={compact} />;
  }

  const selected = new Set(points.selected);

  return Array.from(points.coords.entries(), ([i, pt]) => {
    const active = selected.has(i);

    return (
      <button
        key={i}
        type="button"
        className={s.point}
        data-active={active}
        data-hovered={points.hovered === i}
        data-compact={compact}
        style={geometry.pct(geometry.toPx(pt))}
        aria-label={`Select point ${i + 1}`}
        aria-pressed={active}
        title={`Point ${i + 1}`}
        onClick={(e) => points.onSelect?.(i, multiSelect(e))}
      >
        <span>{i + 1}</span>
      </button>
    );
  });
}

export function CollapsibleMap({
  storageKey,
  action,
  children,
}: {
  storageKey: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const compact = useSheet();
  const [open, setOpen] = useState(() => loadCardOpen(storageKey, compact));

  return (
    <>
      <div className={css.mapRow}>
        <button
          type="button"
          className={css.mapToggle}
          aria-expanded={open}
          onClick={() => {
            setOpen((prev) => {
              const next = !prev;
              saveCardOpen(storageKey, next);
              return next;
            });
          }}
        >
          <IconChevronRight size={13} />
          <span>Map</span>
        </button>
        {open && action}
      </div>
      {open && <div className={css.mapBox}>{children}</div>}
    </>
  );
}

export function ContourMap({ item, size, points, zones, dividers, showDirection = true }: Props) {
  const [hovered, setHovered] = useState<{ itemId: string; zone: number } | null>(null);
  const hoveredZone = hovered?.itemId === item.id ? hovered.zone : null;
  const geometry = useMemo(() => mapGeometry(pathOf(item), closedPath(item), size), [item, size]);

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

  const { toPx, pct, vbX, vbY, boxW, boxH, ratio, sx, d } = geometry;
  const activeZone = showDirection ? zones?.find((z) => z.active) : undefined;
  const activePxPieces = activeZone?.pieces.map((p) => p.map(toPx));
  const direction =
    activePxPieces && pieceLength(activePxPieces) >= Math.max(boxW, boxH) * 0.08
      ? midpointTangent(activePxPieces, sx)
      : null;

  const hoveredEntry = sortedZones?.find(({ i, z }) => z.hovered || hoveredZone === i);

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
                data-hovered={z.hovered || hoveredZone === i}
                data-hidden={z.hidden}
              />
              {z.onSelect && (
                <path
                  d={segD}
                  className={s.zoneHitPath}
                  data-short={isShort}
                  onPointerEnter={() => setHovered({ itemId: item.id, zone: i })}
                  onPointerLeave={() => setHovered(null)}
                  onPointerDown={(e) => {
                    if (e.button === 0) z.onSelect?.(multiSelect(e));
                  }}
                >
                  <title>{z.label}</title>
                </path>
              )}
            </g>
          ))}
          {hoveredEntry && (
            <path
              d={hoveredEntry.segD}
              className={s.zonePath}
              data-active={hoveredEntry.z.active}
              data-hovered="true"
              data-hidden={hoveredEntry.z.hidden}
              style={{ pointerEvents: "none" }}
            />
          )}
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

        {points && (
          <MapPoints points={points} geometry={geometry} compact={points.coords.length > 8} />
        )}
      </div>
    </div>
  );
}
