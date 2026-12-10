import type { PointerEvent } from "react";
import { type DecorTrack, evaluateSmoothSegment, type PathPoint } from "../../shared/index.js";
import { RotateHandle } from "./group-transform-box.js";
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
  rotateAngleDeg?: number | null;
  onStartDrag: (e: PointerEvent<SVGElement>, index: number) => void;
  onStartMoveTrack: (e: PointerEvent<SVGElement>) => void;
  onStartResizeTrack: (e: PointerEvent<SVGElement>, handle: ResizeHandle) => void;
  onStartRotateTrack: (e: PointerEvent<SVGElement>) => void;
  onInsertAndDrag: (
    e: PointerEvent<SVGElement>,
    afterIndex: number,
    nx: number,
    ny: number,
  ) => void;
  onToggleSharp: (index: number) => void;
  onRemove: (index: number) => void;
}

const GUIDE_CASING = "rgba(0,0,0,0.65)";
const GUIDE_STROKE = "rgba(232,122,53,0.9)";
const CLOSING_BRIDGE_CASING = "rgba(0,0,0,0.45)";
const CLOSING_BRIDGE_STROKE = "rgba(232,122,53,0.48)";
const SCALE_BOX_CASING = "rgba(0,0,0,0.45)";
const SCALE_BOX_STROKE = "rgba(232,122,53,0.45)";
const SCALE_BOX_PAD = 12;
const SCALE_HANDLE_SIZE = 7;
const SCALE_HANDLE_HIT = 16;
const MID_HALF = 4.5;
const ENDPOINT_RADIUS = 6;
const INNER_RADIUS = 4.8;
const SHARP_HALF = 5;
const INNER_SHARP_HALF = 4.2;
const HIT_RADIUS = 11;

function buildClosedPathPolys(
  pts: readonly PathPoint[],
  smooth: boolean,
  frameW: number,
  frameH: number,
): { mainPoly: string; closingPoly: string } {
  const scaled: PathPoint[] = pts.map(([nx, ny, sh]) =>
    sh ? [nx * frameW, ny * frameH, sh] : [nx * frameW, ny * frameH],
  );
  const n = scaled.length;
  const lastIdx = n - 1;
  if (!smooth || n < 3) {
    const main = scaled.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    const start = scaled[lastIdx];
    const end = scaled[0];
    const closing =
      start && end
        ? `${start[0].toFixed(1)},${start[1].toFixed(1)} ${end[0].toFixed(1)},${end[1].toFixed(1)}`
        : "";
    return { mainPoly: main, closingPoly: closing };
  }

  const mainSamples: string[] = [];
  for (let seg = 0; seg < lastIdx; seg++) {
    const startK = seg === 0 ? 0 : 1;
    for (let k = startK; k <= 16; k++) {
      const [x, y] = evaluateSmoothSegment(scaled, seg, true, k / 16);
      mainSamples.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
  }

  const closingSamples: string[] = [];
  for (let k = 0; k <= 20; k++) {
    const [x, y] = evaluateSmoothSegment(scaled, lastIdx, true, k / 20);
    closingSamples.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }

  return { mainPoly: mainSamples.join(" "), closingPoly: closingSamples.join(" ") };
}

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
  rotateAngleDeg,
  onStartResize,
  onStartRotate,
}: {
  track: DecorTrack;
  frameW: number;
  frameH: number;
  rotateAngleDeg?: number | null;
  onStartResize: (e: PointerEvent<SVGElement>, handle: ResizeHandle) => void;
  onStartRotate: (e: PointerEvent<SVGElement>) => void;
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
        stroke={SCALE_BOX_CASING}
        strokeWidth={2.4}
        strokeDasharray="3 3"
        pointerEvents="none"
      />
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
      <RotateHandle
        cx={x + w / 2}
        topY={y}
        bottomY={y + h}
        angleDeg={rotateAngleDeg}
        onStartRotate={onStartRotate}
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

function VertexDot({
  cx,
  cy,
  isSharp,
  isEndpoint,
  isSelected,
  onPointerDown,
}: {
  cx: number;
  cy: number;
  isSharp: boolean;
  isEndpoint: boolean;
  isSelected: boolean;
  onPointerDown: (e: PointerEvent<SVGElement>) => void;
}) {
  const radius = isEndpoint ? ENDPOINT_RADIUS : INNER_RADIUS;
  const half = isEndpoint ? SHARP_HALF : INNER_SHARP_HALF;
  const fill = isSelected ? "#ffffff" : isEndpoint ? "var(--accent)" : "var(--card)";
  const stroke = isEndpoint ? "var(--stage)" : "var(--accent)";

  return (
    <g className={styles.handleHit} onPointerDown={onPointerDown}>
      <circle cx={cx} cy={cy} r={HIT_RADIUS} fill="transparent" />
      {isSelected ? (
        <>
          <circle
            cx={cx}
            cy={cy}
            r={radius + 4}
            fill="none"
            stroke={GUIDE_CASING}
            strokeWidth={3}
          />
          <circle cx={cx} cy={cy} r={radius + 4} fill="none" stroke="#ffffff" strokeWidth={1.5} />
        </>
      ) : null}
      {isSharp ? (
        <rect
          x={cx - half}
          y={cy - half}
          width={half * 2}
          height={half * 2}
          fill={fill}
          stroke={stroke}
          strokeWidth={1.8}
        />
      ) : (
        <circle cx={cx} cy={cy} r={radius} fill={fill} stroke={stroke} strokeWidth={1.8} />
      )}
    </g>
  );
}

export function PathHandles({
  track,
  frameW,
  frameH,
  selectedVertex,
  rotateAngleDeg,
  onStartDrag,
  onStartMoveTrack,
  onStartResizeTrack,
  onStartRotateTrack,
  onInsertAndDrag,
  onToggleSharp,
  onRemove,
}: PathHandlesProps) {
  const pts = track.points ?? [];
  if (pts.length < 2) return null;

  const closed = Boolean(track.closed);
  const smooth = Boolean(track.smooth);
  const segCount = closed ? pts.length : pts.length - 1;
  const fullGuidePts = buildPathGuidePoints(pts, closed, smooth, frameW, frameH);
  const hitPoly = fullGuidePts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const { mainPoly, closingPoly } = closed
    ? buildClosedPathPolys(pts, smooth, frameW, frameH)
    : { mainPoly: hitPoly, closingPoly: "" };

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
          rotateAngleDeg={rotateAngleDeg}
          onStartResize={onStartResizeTrack}
          onStartRotate={onStartRotateTrack}
        />
      ) : null}
      {closed && !smooth ? (
        <polygon
          points={hitPoly}
          fill="none"
          stroke="transparent"
          strokeWidth={14}
          className={styles.moveHit}
          onPointerDown={onStartMoveTrack}
        />
      ) : (
        <polyline
          points={hitPoly}
          fill="none"
          stroke="transparent"
          strokeWidth={14}
          className={styles.moveHit}
          onPointerDown={onStartMoveTrack}
        />
      )}

      <polyline
        points={mainPoly}
        fill="none"
        stroke={GUIDE_CASING}
        strokeWidth={3.4}
        strokeDasharray="5 4"
        pointerEvents="none"
      />
      <polyline
        points={mainPoly}
        fill="none"
        stroke={GUIDE_STROKE}
        strokeWidth={1.8}
        strokeDasharray="5 4"
        pointerEvents="none"
      />
      {closed && closingPoly ? (
        <>
          <polyline
            points={closingPoly}
            fill="none"
            stroke={CLOSING_BRIDGE_CASING}
            strokeWidth={2.8}
            strokeDasharray="2 4"
            pointerEvents="none"
          />
          <polyline
            points={closingPoly}
            fill="none"
            stroke={CLOSING_BRIDGE_STROKE}
            strokeWidth={1.4}
            strokeDasharray="2 4"
            pointerEvents="none"
          />
        </>
      ) : null}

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

      {keyedPts.map(({ pt, idx, key }) => (
        <VertexDot
          key={key}
          cx={pt[0] * frameW}
          cy={pt[1] * frameH}
          isSharp={smooth && (pt[2] ?? 0) >= 0.99}
          isEndpoint={idx === 0 || idx === pts.length - 1}
          isSelected={selectedVertex?.trackId === track.id && selectedVertex.index === idx}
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
        />
      ))}
    </g>
  );
}
