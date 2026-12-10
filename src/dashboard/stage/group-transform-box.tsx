import type { PointerEvent } from "react";
import type { DecorTrack } from "../../shared/index.js";
import { buildPathGuidePoints, computeTracksBounds, type ResizeHandle } from "./stage-geometry.js";

export interface GroupBoundsFrameProps {
  tracks: readonly DecorTrack[];
  frameW: number;
  frameH: number;
}

export interface GroupTransformBoxProps {
  tracks: readonly DecorTrack[];
  frameW: number;
  frameH: number;
  rotateAngleDeg?: number | null;
  onPointerDownTrack: (e: PointerEvent<SVGElement>, trackId: string) => void;
  onStartResize: (e: PointerEvent<SVGElement>, handle: ResizeHandle) => void;
  onStartRotate: (e: PointerEvent<SVGElement>) => void;
}

const GUIDE_CASING = "rgba(0,0,0,0.65)";
const GUIDE_STROKE = "rgba(232,122,53,0.9)";
const BOX_CASING = "rgba(0,0,0,0.45)";
const BOX_STROKE = "rgba(255,255,255,0.45)";
const HANDLE_SIZE = 9;
const HANDLE_HIT = 18;
const ROTATE_OFFSET = 18;
const MIN_EDGE_HANDLE_SPAN = 28;

const HANDLE_CURSORS: Record<ResizeHandle, string> = {
  nw: "nwse-resize",
  n: "ns-resize",
  ne: "nesw-resize",
  e: "ew-resize",
  se: "nwse-resize",
  s: "ns-resize",
  sw: "nesw-resize",
  w: "ew-resize",
};

export function GroupBoundsFrame({ tracks, frameW, frameH }: GroupBoundsFrameProps) {
  const bounds = computeTracksBounds(tracks, frameW, frameH);
  if (!bounds) return null;

  const x = bounds.minX * frameW;
  const y = bounds.minY * frameH;
  const w = (bounds.maxX - bounds.minX) * frameW;
  const h = (bounds.maxY - bounds.minY) * frameH;

  return (
    <g pointerEvents="none">
      <rect
        x={x}
        y={y}
        width={Math.max(w, 1)}
        height={Math.max(h, 1)}
        fill="none"
        stroke={BOX_CASING}
        strokeWidth={2.4}
      />
      <rect
        x={x}
        y={y}
        width={Math.max(w, 1)}
        height={Math.max(h, 1)}
        fill="none"
        stroke={BOX_STROKE}
        strokeWidth={1}
      />
    </g>
  );
}

export function RotateHandle({
  cx,
  topY,
  bottomY,
  angleDeg,
  onStartRotate,
}: {
  cx: number;
  topY: number;
  bottomY: number;
  angleDeg?: number | null;
  onStartRotate: (e: PointerEvent<SVGElement>) => void;
}) {
  const placeBelow = topY < ROTATE_OFFSET + 8;
  const stemY1 = placeBelow ? bottomY : topY;
  const handleY = placeBelow ? bottomY + ROTATE_OFFSET : topY - ROTATE_OFFSET;

  return (
    <g
      style={{ cursor: "grab" }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        onStartRotate(e);
      }}
    >
      <line
        x1={cx}
        y1={stemY1}
        x2={cx}
        y2={handleY}
        stroke={BOX_CASING}
        strokeWidth={2.4}
        pointerEvents="none"
      />
      <line
        x1={cx}
        y1={stemY1}
        x2={cx}
        y2={handleY}
        stroke="var(--accent)"
        strokeWidth={1.2}
        pointerEvents="none"
      />
      <circle cx={cx} cy={handleY} r={11} fill="transparent" />
      <circle
        cx={cx}
        cy={handleY}
        r={4.8}
        fill="var(--card)"
        stroke="var(--accent)"
        strokeWidth={1.6}
      />
      {typeof angleDeg === "number" ? (
        <text
          x={cx + 12}
          y={handleY + 4}
          fill="#ffffff"
          stroke="rgba(0,0,0,0.8)"
          strokeWidth={3}
          paintOrder="stroke"
          fontSize={11}
          fontWeight={600}
          pointerEvents="none"
        >
          {angleDeg}°
        </text>
      ) : null}
    </g>
  );
}

export function GroupTransformBox({
  tracks,
  frameW,
  frameH,
  rotateAngleDeg,
  onPointerDownTrack,
  onStartResize,
  onStartRotate,
}: GroupTransformBoxProps) {
  const bounds = computeTracksBounds(tracks, frameW, frameH);
  if (!bounds) return null;

  const x = bounds.minX * frameW;
  const y = bounds.minY * frameH;
  const w = (bounds.maxX - bounds.minX) * frameW;
  const h = (bounds.maxY - bounds.minY) * frameH;
  const cx = x + w / 2;
  const cy = y + h / 2;

  const handles: Array<{ id: ResizeHandle; hx: number; hy: number }> = [
    { id: "nw", hx: x, hy: y },
    { id: "ne", hx: x + w, hy: y },
    { id: "se", hx: x + w, hy: y + h },
    { id: "sw", hx: x, hy: y + h },
  ];
  if (w >= MIN_EDGE_HANDLE_SPAN) {
    handles.push({ id: "n", hx: cx, hy: y }, { id: "s", hx: cx, hy: y + h });
  }

  if (h >= MIN_EDGE_HANDLE_SPAN) {
    handles.push({ id: "e", hx: x + w, hy: cy }, { id: "w", hx: x, hy: cy });
  }

  return (
    <g>
      {tracks.map((track) => {
        const pts = track.points ?? [];
        if (pts.length < 2) return null;
        const closed = Boolean(track.closed);
        const guidePts = buildPathGuidePoints(pts, closed, Boolean(track.smooth), frameW, frameH);
        const poly = guidePts.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(" ");
        const first = pts[0];
        const last = pts[pts.length - 1];
        return (
          <g key={track.id}>
            <polyline
              points={poly}
              fill="none"
              stroke="transparent"
              strokeWidth={14}
              style={{ cursor: "move", pointerEvents: "stroke" }}
              onPointerDown={(e) => onPointerDownTrack(e, track.id)}
            />
            <polyline
              points={poly}
              fill="none"
              stroke={GUIDE_CASING}
              strokeWidth={3.4}
              strokeDasharray="5 4"
              pointerEvents="none"
            />
            <polyline
              points={poly}
              fill="none"
              stroke={GUIDE_STROKE}
              strokeWidth={1.8}
              strokeDasharray="5 4"
              pointerEvents="none"
            />
            {first ? (
              <circle
                cx={first[0] * frameW}
                cy={first[1] * frameH}
                r={3.2}
                fill="var(--accent)"
                stroke="var(--stage)"
                strokeWidth={1.3}
                pointerEvents="none"
              />
            ) : null}
            {!closed && last ? (
              <circle
                cx={last[0] * frameW}
                cy={last[1] * frameH}
                r={3.2}
                fill="var(--accent)"
                stroke="var(--stage)"
                strokeWidth={1.3}
                pointerEvents="none"
              />
            ) : null}
          </g>
        );
      })}

      <RotateHandle
        cx={cx}
        topY={y}
        bottomY={y + h}
        angleDeg={rotateAngleDeg}
        onStartRotate={onStartRotate}
      />

      {handles.map(({ id, hx, hy }) => (
        <g
          key={id}
          style={{ cursor: HANDLE_CURSORS[id] }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            onStartResize(e, id);
          }}
        >
          <rect
            x={hx - HANDLE_HIT / 2}
            y={hy - HANDLE_HIT / 2}
            width={HANDLE_HIT}
            height={HANDLE_HIT}
            fill="transparent"
          />
          <rect
            x={hx - HANDLE_SIZE / 2}
            y={hy - HANDLE_SIZE / 2}
            width={HANDLE_SIZE}
            height={HANDLE_SIZE}
            rx={1.5}
            fill="var(--card)"
            stroke="var(--accent)"
            strokeWidth={1.6}
          />
        </g>
      ))}
    </g>
  );
}
