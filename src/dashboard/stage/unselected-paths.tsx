import { type PointerEvent, useState } from "react";
import type { DecorTrack } from "../../shared/index.js";
import { buildPathGuidePoints } from "./stage-geometry.js";

export interface UnselectedPathsProps {
  tracks: readonly DecorTrack[];
  frameW: number;
  frameH: number;
  onPointerDownTrack: (e: PointerEvent<SVGElement>, trackId: string) => void;
}

const IDLE_CASING = "rgba(0, 0, 0, 0.55)";
const IDLE_STROKE = "rgba(255, 255, 255, 0.42)";
const HOVER_CASING = "rgba(0, 0, 0, 0.72)";
const HOVER_STROKE = "rgba(255, 255, 255, 0.88)";
const IDLE_DOT = "rgba(255, 255, 255, 0.52)";
const HOVER_DOT = "#ffffff";
const IDLE_DOT_STROKE = "rgba(0, 0, 0, 0.65)";

function UnselectedPathItem({
  track,
  frameW,
  frameH,
  hovered,
  onHover,
  onPointerDown,
}: {
  track: DecorTrack;
  frameW: number;
  frameH: number;
  hovered: boolean;
  onHover: (id: string | null) => void;
  onPointerDown: (e: PointerEvent<SVGElement>) => void;
}) {
  const pts = track.points ?? [];
  if (pts.length < 2) return null;
  const closed = Boolean(track.closed);
  const smooth = Boolean(track.smooth);
  const guidePts = buildPathGuidePoints(pts, closed, smooth, frameW, frameH);
  const poly = guidePts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const first = pts[0];
  const last = pts[pts.length - 1];
  const casing = hovered ? HOVER_CASING : IDLE_CASING;
  const stroke = hovered ? HOVER_STROKE : IDLE_STROKE;
  const strokeWidth = hovered ? 1.6 : 1.2;
  const casingWidth = hovered ? 3.2 : 2.6;
  const dotFill = hovered ? HOVER_DOT : IDLE_DOT;
  const dotRadius = hovered ? 3.2 : 2.5;
  const Shape = closed && !smooth ? "polygon" : "polyline";

  return (
    <g>
      <Shape
        points={poly}
        fill="none"
        stroke="transparent"
        strokeWidth={12}
        style={{ cursor: "pointer", pointerEvents: "stroke" }}
        onPointerEnter={() => onHover(track.id)}
        onPointerLeave={() => onHover(null)}
        onPointerDown={onPointerDown}
      />
      <Shape
        points={poly}
        fill="none"
        stroke={casing}
        strokeWidth={casingWidth}
        strokeDasharray="3 4"
        pointerEvents="none"
      />
      <Shape
        points={poly}
        fill="none"
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeDasharray="3 4"
        pointerEvents="none"
      />
      {first ? (
        <circle
          cx={first[0] * frameW}
          cy={first[1] * frameH}
          r={dotRadius}
          fill={dotFill}
          stroke={IDLE_DOT_STROKE}
          strokeWidth={1.2}
          pointerEvents="none"
        />
      ) : null}
      {!closed && last ? (
        <circle
          cx={last[0] * frameW}
          cy={last[1] * frameH}
          r={dotRadius}
          fill={dotFill}
          stroke={IDLE_DOT_STROKE}
          strokeWidth={1.2}
          pointerEvents="none"
        />
      ) : null}
    </g>
  );
}

export function UnselectedPaths({
  tracks,
  frameW,
  frameH,
  onPointerDownTrack,
}: UnselectedPathsProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  return (
    <g>
      {tracks.map((track) => (
        <UnselectedPathItem
          key={track.id}
          track={track}
          frameW={frameW}
          frameH={frameH}
          hovered={hoveredId === track.id}
          onHover={(id) => setHoveredId(id)}
          onPointerDown={(e) => onPointerDownTrack(e, track.id)}
        />
      ))}
    </g>
  );
}
