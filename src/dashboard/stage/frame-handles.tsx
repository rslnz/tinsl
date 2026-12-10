import type { PointerEvent } from "react";
import type { DecorTrack, Point2D } from "../../shared/index.js";
import styles from "./stage.module.css";

export interface FrameHandlesProps {
  track: DecorTrack;
  frameW: number;
  frameH: number;
  onStartDrag: (e: PointerEvent<SVGElement>, index: number) => void;
}

const CORNER_IDS = ["tl", "tr", "br", "bl"] as const;
const CORNER_HALF = 5;
const HIT_HALF = 11;
const DEFAULT_CORNERS: readonly Point2D[] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

export function FrameHandles({ track, frameW, frameH, onStartDrag }: FrameHandlesProps) {
  const corners = track.corners?.length === 4 ? track.corners : DEFAULT_CORNERS;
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
      {corners.map(([nx, ny], idx) => {
        const cx = nx * frameW;
        const cy = ny * frameH;
        return (
          <g
            key={`${track.id}-${CORNER_IDS[idx] ?? idx}`}
            className={styles.handleHit}
            onPointerDown={(e) => onStartDrag(e, idx)}
          >
            <rect
              x={cx - HIT_HALF}
              y={cy - HIT_HALF}
              width={HIT_HALF * 2}
              height={HIT_HALF * 2}
              fill="transparent"
            />
            <rect
              x={cx - CORNER_HALF}
              y={cy - CORNER_HALF}
              width={CORNER_HALF * 2}
              height={CORNER_HALF * 2}
              fill="var(--accent)"
              stroke="var(--stage)"
              strokeWidth={1.6}
            />
          </g>
        );
      })}
    </g>
  );
}
