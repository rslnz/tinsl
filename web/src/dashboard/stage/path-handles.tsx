import type { DecorTrack } from "@tinsl/shared";
import type { PointerEvent } from "react";
import styles from "./stage.module.css";

export interface PathHandlesProps {
  track: DecorTrack;
  frameW: number;
  frameH: number;
  onStartDrag: (e: PointerEvent<SVGCircleElement>, index: number) => void;
  onInsert: (afterIndex: number) => void;
  onRemove: (index: number) => void;
}

const GUIDE_STROKE = "rgba(232,122,53,0.45)";
const MID_HALF = 4.5;
const VERTEX_RADIUS = 5.5;

export function PathHandles({
  track,
  frameW,
  frameH,
  onStartDrag,
  onInsert,
  onRemove,
}: PathHandlesProps) {
  const pts = track.points ?? [];
  if (pts.length < 2) return null;
  const segCount = track.closed ? pts.length : pts.length - 1;
  const polyPoints = pts.map(([nx, ny]) => `${nx * frameW},${ny * frameH}`).join(" ");

  const seen = new Map<string, number>();
  const keyedPts = pts.map((pt, idx) => {
    const base = `${pt[0].toFixed(4)}:${pt[1].toFixed(4)}`;
    const dup = seen.get(base) ?? 0;
    seen.set(base, dup + 1);
    return { pt, idx, key: `${track.id}-pt-${base}-${dup}` };
  });

  return (
    <g>
      {track.closed ? (
        <polygon
          points={polyPoints}
          fill="none"
          stroke={GUIDE_STROKE}
          strokeWidth={1.2}
          strokeDasharray="4 4"
        />
      ) : (
        <polyline
          points={polyPoints}
          fill="none"
          stroke={GUIDE_STROKE}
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
        const diamond = `${mx},${my - MID_HALF} ${mx + MID_HALF},${my} ${mx},${my + MID_HALF} ${mx - MID_HALF},${my}`;
        return (
          <polygon
            key={`${track.id}-mid-${a[0]}-${a[1]}-${b[0]}-${b[1]}`}
            points={diamond}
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
          r={VERTEX_RADIUS}
          fill="var(--accent)"
          stroke="var(--stage)"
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
