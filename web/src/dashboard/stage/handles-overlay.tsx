import type { DecorTrack, PathPoint, Point2D } from "@tinsl/shared";
import { type PointerEvent, useRef, useState } from "react";
import styles from "./stage.module.css";

export interface HandlesOverlayProps {
  tracks: readonly DecorTrack[];
  selectedTrackIds: readonly string[];
  frameW: number;
  frameH: number;
  onSelectTrack: (trackId: string) => void;
  onUpdateTrack: (trackId: string, patch: Partial<DecorTrack>, record?: boolean) => void;
}

const SNAP_THRESHOLD = 0.015;
const SNAP_TARGETS = [0, 0.5, 1] as const;
const CORNER_IDS = ["tl", "tr", "br", "bl"] as const;

function snapNormalized(val: number, bypass: boolean): { value: number; guide: number | null } {
  const clamped = Math.max(0, Math.min(1, val));
  if (bypass) return { value: Number(clamped.toFixed(4)), guide: null };
  for (const t of SNAP_TARGETS) {
    if (Math.abs(clamped - t) < SNAP_THRESHOLD) return { value: t, guide: t };
  }
  return { value: Number(clamped.toFixed(4)), guide: null };
}

interface DragState {
  pointerId: number;
  trackId: string;
  kind: "path" | "corner";
  index: number;
}

function PathHandles({
  track,
  frameW,
  frameH,
  onStartDrag,
  onInsert,
  onRemove,
}: {
  track: DecorTrack;
  frameW: number;
  frameH: number;
  onStartDrag: (e: PointerEvent<SVGCircleElement>, index: number) => void;
  onInsert: (afterIndex: number) => void;
  onRemove: (index: number) => void;
}) {
  const pts = track.points ?? [];
  if (pts.length < 2) return null;
  const segCount = track.closed ? pts.length : pts.length - 1;
  const polyPoints = pts.map(([nx, ny]) => `${nx * frameW},${ny * frameH}`).join(" ");

  const ptSeen = new Map<string, number>();
  const keyedPts = pts.map((pt, idx) => {
    const base = `${pt[0].toFixed(4)}:${pt[1].toFixed(4)}`;
    const dup = ptSeen.get(base) ?? 0;
    ptSeen.set(base, dup + 1);
    return { pt, idx, key: `${track.id}-pt-${base}-${dup}` };
  });

  return (
    <g>
      {track.closed ? (
        <polygon
          points={polyPoints}
          fill="none"
          stroke="rgba(232,122,53,0.45)"
          strokeWidth={1.2}
          strokeDasharray="4 4"
        />
      ) : (
        <polyline
          points={polyPoints}
          fill="none"
          stroke="rgba(232,122,53,0.45)"
          strokeWidth={1.2}
          strokeDasharray="4 4"
        />
      )}

      {Array.from({ length: segCount }, (_, segIdx) => {
        const a = pts[segIdx];
        const b = pts[(segIdx + 1) % pts.length];
        if (!a || !b) return null;
        const mx = ((a[0] + b[0]) / 2) * frameW;
        const my = ((a[1] + b[1]) / 2) * frameH;
        return (
          <polygon
            key={`${track.id}-mid-${a[0]}-${a[1]}-${b[0]}-${b[1]}`}
            points={`${mx},${my - 4.5} ${mx + 4.5},${my} ${mx},${my + 4.5} ${mx - 4.5},${my}`}
            fill="var(--card)"
            stroke="var(--accent)"
            strokeWidth={1.3}
            className={styles.midHit}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              onInsert(segIdx);
            }}
          />
        );
      })}

      {keyedPts.map(({ pt: [nx, ny], idx, key }) => (
        <circle
          key={key}
          cx={nx * frameW}
          cy={ny * frameH}
          r={5.5}
          fill="var(--accent)"
          stroke="#18181b"
          strokeWidth={1.8}
          className={styles.handleHit}
          onPointerDown={(e) => {
            if (e.button === 2) {
              e.stopPropagation();
              onRemove(idx);
              return;
            }
            onStartDrag(e, idx);
          }}
        />
      ))}
    </g>
  );
}

function FrameHandles({
  track,
  frameW,
  frameH,
  onStartDrag,
}: {
  track: DecorTrack;
  frameW: number;
  frameH: number;
  onStartDrag: (e: PointerEvent<SVGRectElement>, index: number) => void;
}) {
  const corners: Point2D[] =
    track.corners?.length === 4
      ? track.corners
      : [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ];
  const polyPoints = corners.map(([nx, ny]) => `${nx * frameW},${ny * frameH}`).join(" ");

  return (
    <g>
      <polygon
        points={polyPoints}
        fill="none"
        stroke="rgba(232,122,53,0.45)"
        strokeWidth={1.2}
        strokeDasharray="4 4"
      />
      {corners.map(([nx, ny], idx) => (
        <rect
          key={`${track.id}-${CORNER_IDS[idx] ?? idx}`}
          x={nx * frameW - 5}
          y={ny * frameH - 5}
          width={10}
          height={10}
          fill="var(--accent)"
          stroke="#18181b"
          strokeWidth={1.6}
          className={styles.handleHit}
          onPointerDown={(e) => onStartDrag(e, idx)}
        />
      ))}
    </g>
  );
}

export function HandlesOverlay({
  tracks,
  selectedTrackIds,
  frameW,
  frameH,
  onSelectTrack,
  onUpdateTrack,
}: HandlesOverlayProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });

  const pointerToNorm = (clientX: number, clientY: number): Point2D => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width < 1 || rect.height < 1) return [0.5, 0.5];
    return [(clientX - rect.left) / rect.width, (clientY - rect.top) / rect.height];
  };

  const applyDrag = (e: PointerEvent<SVGSVGElement>, record: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const track = tracks.find((t) => t.id === drag.trackId);
    if (!track) return;

    const [rawX, rawY] = pointerToNorm(e.clientX, e.clientY);
    const sx = snapNormalized(rawX, e.altKey);
    const sy = snapNormalized(rawY, e.altKey);
    setGuides(record ? { x: null, y: null } : { x: sx.guide, y: sy.guide });

    if (drag.kind === "path" && track.points) {
      const nextPts: PathPoint[] = track.points.map((pt, i) => {
        if (i !== drag.index) return pt;
        return pt[2] ? [sx.value, sy.value, pt[2]] : [sx.value, sy.value];
      });
      onUpdateTrack(track.id, { points: nextPts }, record);
      return;
    }

    if (drag.kind === "corner") {
      const cur: Point2D[] =
        track.corners?.length === 4
          ? track.corners.map((c) => [...c] as Point2D)
          : [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 1],
            ];
      cur[drag.index] = [sx.value, sy.value];
      onUpdateTrack(track.id, { corners: cur }, record);
    }
  };

  const startHandleDrag = (
    e: PointerEvent<SVGElement>,
    trackId: string,
    kind: "path" | "corner",
    index: number,
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    onSelectTrack(trackId);
    svgRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = { pointerId: e.pointerId, trackId, kind, index };
  };

  const insertPathPoint = (track: DecorTrack, afterIndex: number) => {
    const pts = track.points ?? [];
    const a = pts[afterIndex];
    const b = pts[(afterIndex + 1) % pts.length];
    if (!a || !b) return;
    const mid: PathPoint = [
      Number(((a[0] + b[0]) / 2).toFixed(4)),
      Number(((a[1] + b[1]) / 2).toFixed(4)),
    ];
    const next = [...pts];
    next.splice(afterIndex + 1, 0, mid);
    onUpdateTrack(track.id, { points: next }, true);
  };

  const removePathPoint = (track: DecorTrack, idx: number) => {
    const pts = track.points ?? [];
    if (pts.length <= 2) return;
    onUpdateTrack(track.id, { points: pts.filter((_, i) => i !== idx) }, true);
  };

  const selectedSet = new Set(selectedTrackIds);

  return (
    <svg
      ref={svgRef}
      className={styles.handlesSvg}
      viewBox={`0 0 ${frameW} ${frameH}`}
      onContextMenu={(e) => e.preventDefault()}
      onPointerMove={(e) => applyDrag(e, false)}
      onPointerUp={(e) => {
        if (dragRef.current?.pointerId !== e.pointerId) return;
        applyDrag(e, true);
        dragRef.current = null;
      }}
      onPointerCancel={(e) => {
        if (dragRef.current?.pointerId !== e.pointerId) return;
        applyDrag(e, true);
        dragRef.current = null;
      }}
    >
      <title>Element geometry handles</title>
      {guides.x !== null ? (
        <line
          x1={guides.x * frameW}
          y1={0}
          x2={guides.x * frameW}
          y2={frameH}
          stroke="var(--accent)"
          strokeWidth={1}
          strokeDasharray="4 4"
        />
      ) : null}
      {guides.y !== null ? (
        <line
          x1={0}
          y1={guides.y * frameH}
          x2={frameW}
          y2={guides.y * frameH}
          stroke="var(--accent)"
          strokeWidth={1}
          strokeDasharray="4 4"
        />
      ) : null}

      {tracks.map((track) => {
        if (track.visible === false || !selectedSet.has(track.id)) return null;
        if (track.kind === "path") {
          return (
            <PathHandles
              key={track.id}
              track={track}
              frameW={frameW}
              frameH={frameH}
              onStartDrag={(e, idx) => startHandleDrag(e, track.id, "path", idx)}
              onInsert={(segIdx) => insertPathPoint(track, segIdx)}
              onRemove={(idx) => removePathPoint(track, idx)}
            />
          );
        }
        if (track.kind === "edges") {
          return (
            <FrameHandles
              key={track.id}
              track={track}
              frameW={frameW}
              frameH={frameH}
              onStartDrag={(e, idx) => startHandleDrag(e, track.id, "corner", idx)}
            />
          );
        }
        return null;
      })}
    </svg>
  );
}
