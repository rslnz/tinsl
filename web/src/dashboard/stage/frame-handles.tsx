import type { DecorTrack, Point2D } from "@tinsl/shared";
import type { PointerEvent } from "react";
import styles from "./stage.module.css";

export interface FrameHandlesProps {
  track: DecorTrack;
  frameW: number;
  frameH: number;
  onStartDrag: (e: PointerEvent<SVGRectElement>, index: number) => void;
}

const CORNER_IDS = ["tl", "tr", "br", "bl"] as const;
const CORNER_HALF = 5;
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
      {corners.map(([nx, ny], idx) => (
        <rect
          key={`${track.id}-${CORNER_IDS[idx] ?? idx}`}
          x={nx * frameW - CORNER_HALF}
          y={ny * frameH - CORNER_HALF}
          width={CORNER_HALF * 2}
          height={CORNER_HALF * 2}
          fill="var(--accent)"
          stroke="var(--stage)"
          strokeWidth={1.6}
          className={styles.handleHit}
          onPointerDown={(e) => onStartDrag(e, idx)}
        />
      ))}
    </g>
  );
}
