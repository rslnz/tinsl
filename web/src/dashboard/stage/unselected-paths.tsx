import type { DecorTrack } from "@tinsl/shared";
import { buildPathGuidePoints } from "./stage-geometry.js";

export interface UnselectedPathsProps {
  tracks: readonly DecorTrack[];
  frameW: number;
  frameH: number;
  onSelectTrack: (trackId: string, multi: boolean) => void;
}

const IDLE_CASING = "rgba(0, 0, 0, 0.55)";
const IDLE_STROKE = "rgba(255, 255, 255, 0.42)";
const IDLE_DOT = "rgba(255, 255, 255, 0.52)";
const IDLE_DOT_STROKE = "rgba(0, 0, 0, 0.65)";

export function UnselectedPaths({ tracks, frameW, frameH, onSelectTrack }: UnselectedPathsProps) {
  return (
    <g>
      {tracks.map((track) => {
        const pts = track.points ?? [];
        if (pts.length < 2) return null;
        const closed = Boolean(track.closed);
        const smooth = Boolean(track.smooth);
        const guidePts = buildPathGuidePoints(pts, closed, smooth, frameW, frameH);
        const poly = guidePts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
        const first = pts[0];
        const last = pts[pts.length - 1];

        const handlePointerDown = (e: React.PointerEvent<SVGElement>) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          onSelectTrack(track.id, e.metaKey || e.ctrlKey);
        };

        return (
          <g key={track.id}>
            {closed && !smooth ? (
              <>
                <polygon
                  points={poly}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={12}
                  style={{ cursor: "pointer", pointerEvents: "stroke" }}
                  onPointerDown={handlePointerDown}
                />
                <polygon
                  points={poly}
                  fill="none"
                  stroke={IDLE_CASING}
                  strokeWidth={2.6}
                  strokeDasharray="3 4"
                  pointerEvents="none"
                />
                <polygon
                  points={poly}
                  fill="none"
                  stroke={IDLE_STROKE}
                  strokeWidth={1.2}
                  strokeDasharray="3 4"
                  pointerEvents="none"
                />
              </>
            ) : (
              <>
                <polyline
                  points={poly}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={12}
                  style={{ cursor: "pointer", pointerEvents: "stroke" }}
                  onPointerDown={handlePointerDown}
                />
                <polyline
                  points={poly}
                  fill="none"
                  stroke={IDLE_CASING}
                  strokeWidth={2.6}
                  strokeDasharray="3 4"
                  pointerEvents="none"
                />
                <polyline
                  points={poly}
                  fill="none"
                  stroke={IDLE_STROKE}
                  strokeWidth={1.2}
                  strokeDasharray="3 4"
                  pointerEvents="none"
                />
              </>
            )}
            {first ? (
              <circle
                cx={first[0] * frameW}
                cy={first[1] * frameH}
                r={2.5}
                fill={IDLE_DOT}
                stroke={IDLE_DOT_STROKE}
                strokeWidth={1.2}
                pointerEvents="none"
              />
            ) : null}
            {!closed && last ? (
              <circle
                cx={last[0] * frameW}
                cy={last[1] * frameH}
                r={2.5}
                fill={IDLE_DOT}
                stroke={IDLE_DOT_STROKE}
                strokeWidth={1.2}
                pointerEvents="none"
              />
            ) : null}
          </g>
        );
      })}
    </g>
  );
}
