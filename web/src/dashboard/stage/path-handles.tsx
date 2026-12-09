import type { DecorTrack } from "@tinsl/shared";
import type { PointerEvent } from "react";
import styles from "./stage.module.css";
import {
  buildPathGuidePoints,
  computeSegmentMidpoint,
  computeTracksBounds,
  MIN_MIDPOINT_SEGMENT_PX,
  type ResizeHandle,
  type SelectedVertex,
} from "./stage-geometry.js";

export interface PathHandlesProps {
  track: DecorTrack;
  frameW: number;
  frameH: number;
  selectedVertex: SelectedVertex | null;
  onStartDrag: (e: PointerEvent<SVGElement>, index: number) => void;
  onStartMoveTrack: (e: PointerEvent<SVGElement>) => void;
  onStartResizeTrack: (e: PointerEvent<SVGElement>, handle: ResizeHandle) => void;
  onInsertAndDrag: (
    e: PointerEvent<SVGElement>,
    afterIndex: number,
    nx: number,
    ny: number,
  ) => void;
  onToggleSharp: (index: number) => void;
  onRemove: (index: number) => void;
}

const GUIDE_STROKE = "rgba(232,122,53,0.85)";
const SCALE_BOX_STROKE = "rgba(232,122,53,0.38)";
const SCALE_BOX_PAD = 12;
const SCALE_HANDLE_SIZE = 7;
const SCALE_HANDLE_HIT = 16;
const MID_HALF = 4.5;
const VERTEX_RADIUS = 5.5;
const SHARP_HALF = 5;
const HIT_RADIUS = 11;

const CORNER_CURSORS: Record<"nw" | "ne" | "se" | "sw", string> = {
  nw: "nwse-resize",
  ne: "nesw-resize",
  se: "nwse-resize",
  sw: "nesw-resize",
};

function SinglePathScaleBox({
  track,
  frameW,
  frameH,
  onStartResize,
}: {
  track: DecorTrack;
  frameW: number;
  frameH: number;
  onStartResize: (e: PointerEvent<SVGElement>, handle: ResizeHandle) => void;
}) {
  const bounds = computeTracksBounds([track], frameW, frameH);
  if (!bounds) return null;
  const x = bounds.minX * frameW - SCALE_BOX_PAD;
  const y = bounds.minY * frameH - SCALE_BOX_PAD;
  const w = (bounds.maxX - bounds.minX) * frameW + SCALE_BOX_PAD * 2;
  const h = (bounds.maxY - bounds.minY) * frameH + SCALE_BOX_PAD * 2;
  const corners: Array<{ id: "nw" | "ne" | "se" | "sw"; hx: number; hy: number }> = [
    { id: "nw", hx: x, hy: y },
    { id: "ne", hx: x + w, hy: y },
    { id: "se", hx: x + w, hy: y + h },
    { id: "sw", hx: x, hy: y + h },
  ];

  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        fill="none"
        stroke={SCALE_BOX_STROKE}
        strokeWidth={1}
        strokeDasharray="3 3"
        pointerEvents="none"
      />
      {corners.map(({ id, hx, hy }) => (
        <g
          key={id}
          style={{ cursor: CORNER_CURSORS[id] }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            onStartResize(e, id);
          }}
        >
          <rect
            x={hx - SCALE_HANDLE_HIT / 2}
            y={hy - SCALE_HANDLE_HIT / 2}
            width={SCALE_HANDLE_HIT}
            height={SCALE_HANDLE_HIT}
            fill="transparent"
          />
          <rect
            x={hx - SCALE_HANDLE_SIZE / 2}
            y={hy - SCALE_HANDLE_SIZE / 2}
            width={SCALE_HANDLE_SIZE}
            height={SCALE_HANDLE_SIZE}
            rx={1.5}
            fill="var(--card)"
            stroke="var(--accent)"
            strokeWidth={1.4}
          />
        </g>
      ))}
    </g>
  );
}

export function PathHandles({
  track,
  frameW,
  frameH,
  selectedVertex,
  onStartDrag,
  onStartMoveTrack,
  onStartResizeTrack,
  onInsertAndDrag,
  onToggleSharp,
  onRemove,
}: PathHandlesProps) {
  const pts = track.points ?? [];
  if (pts.length < 2) return null;

  const closed = Boolean(track.closed);
  const smooth = Boolean(track.smooth);
  const segCount = closed ? pts.length : pts.length - 1;
  const guidePts = buildPathGuidePoints(pts, closed, smooth, frameW, frameH);
  const polyPoints = guidePts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

  const seen = new Map<string, number>();
  const keyedPts = pts.map((pt, idx) => {
    const base = `${pt[0].toFixed(4)}:${pt[1].toFixed(4)}`;
    const dup = seen.get(base) ?? 0;
    seen.set(base, dup + 1);
    return { pt, idx, key: `${track.id}-pt-${base}-${dup}` };
  });

  return (
    <g>
      {pts.length >= 3 ? (
        <SinglePathScaleBox
          track={track}
          frameW={frameW}
          frameH={frameH}
          onStartResize={onStartResizeTrack}
        />
      ) : null}
      {closed && !smooth ? (
        <>
          <polygon
            points={polyPoints}
            fill="none"
            stroke="transparent"
            strokeWidth={14}
            className={styles.moveHit}
            onPointerDown={onStartMoveTrack}
          />
          <polygon
            points={polyPoints}
            fill="none"
            stroke={GUIDE_STROKE}
            strokeWidth={1.8}
            strokeDasharray="5 4"
            pointerEvents="none"
          />
        </>
      ) : (
        <>
          <polyline
            points={polyPoints}
            fill="none"
            stroke="transparent"
            strokeWidth={14}
            className={styles.moveHit}
            onPointerDown={onStartMoveTrack}
          />
          <polyline
            points={polyPoints}
            fill="none"
            stroke={GUIDE_STROKE}
            strokeWidth={1.8}
            strokeDasharray="5 4"
            pointerEvents="none"
          />
        </>
      )}

      {Array.from({ length: segCount }, (_, segIdx) => {
        const mid = computeSegmentMidpoint(pts, segIdx, closed, smooth, frameW, frameH);
        if (!mid || mid.segLenPx < MIN_MIDPOINT_SEGMENT_PX) return null;
        const a = pts[segIdx];
        const b = pts[(segIdx + 1) % pts.length];
        if (!a || !b) return null;
        const diamond = `${mid.x},${mid.y - MID_HALF} ${mid.x + MID_HALF},${mid.y} ${mid.x},${mid.y + MID_HALF} ${mid.x - MID_HALF},${mid.y}`;
        return (
          <g
            key={`${track.id}-mid-${a[0]}-${a[1]}-${b[0]}-${b[1]}`}
            className={styles.midHit}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              onInsertAndDrag(e, segIdx, mid.nx, mid.ny);
            }}
          >
            <circle cx={mid.x} cy={mid.y} r={HIT_RADIUS - 1} fill="transparent" />
            <polygon points={diamond} fill="var(--card)" stroke="var(--accent)" strokeWidth={1.3} />
          </g>
        );
      })}

      {keyedPts.map(({ pt, idx, key }) => {
        const cx = pt[0] * frameW;
        const cy = pt[1] * frameH;
        const isSharp = smooth && Boolean(pt[2]);
        const isSelected = selectedVertex?.trackId === track.id && selectedVertex.index === idx;

        return (
          <g
            key={key}
            className={styles.handleHit}
            onPointerDown={(e) => {
              if (e.button === 2) {
                e.stopPropagation();
                onRemove(idx);
                return;
              }
              if (e.button === 0 && e.detail >= 2 && smooth) {
                e.stopPropagation();
                onToggleSharp(idx);
                return;
              }
              onStartDrag(e, idx);
            }}
          >
            <circle cx={cx} cy={cy} r={HIT_RADIUS} fill="transparent" />
            {isSelected ? (
              <circle
                cx={cx}
                cy={cy}
                r={VERTEX_RADIUS + 4}
                fill="none"
                stroke="#ffffff"
                strokeWidth={1.5}
              />
            ) : null}
            {isSharp ? (
              <rect
                x={cx - SHARP_HALF}
                y={cy - SHARP_HALF}
                width={SHARP_HALF * 2}
                height={SHARP_HALF * 2}
                fill={isSelected ? "#ffffff" : "var(--accent)"}
                stroke="var(--stage)"
                strokeWidth={1.8}
              />
            ) : (
              <circle
                cx={cx}
                cy={cy}
                r={VERTEX_RADIUS}
                fill={isSelected ? "#ffffff" : "var(--accent)"}
                stroke="var(--stage)"
                strokeWidth={1.8}
              />
            )}
          </g>
        );
      })}
    </g>
  );
}
