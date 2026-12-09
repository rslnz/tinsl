import type { DecorTrack } from "@tinsl/shared";
import type { PointerEvent } from "react";
import { buildPathGuidePoints, computeTracksBounds, type ResizeHandle } from "./stage-geometry.js";

export interface GroupTransformBoxProps {
  tracks: readonly DecorTrack[];
  frameW: number;
  frameH: number;
  onStartMove: (e: PointerEvent<SVGElement>) => void;
  onStartResize: (e: PointerEvent<SVGElement>, handle: ResizeHandle) => void;
}

const GUIDE_CASING = "rgba(0,0,0,0.55)";
const GUIDE_STROKE = "rgba(232,122,53,0.7)";
const HANDLE_SIZE = 9;
const HANDLE_HIT = 18;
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

export function GroupTransformBox({
  tracks,
  frameW,
  frameH,
  onStartMove,
  onStartResize,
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
        const guidePts = buildPathGuidePoints(
          pts,
          Boolean(track.closed),
          Boolean(track.smooth),
          frameW,
          frameH,
        );
        const poly = guidePts.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(" ");
        return (
          <g key={track.id} pointerEvents="none">
            <polyline
              points={poly}
              fill="none"
              stroke={GUIDE_CASING}
              strokeWidth={3.2}
              strokeDasharray="5 4"
            />
            <polyline
              points={poly}
              fill="none"
              stroke={GUIDE_STROKE}
              strokeWidth={1.6}
              strokeDasharray="5 4"
            />
          </g>
        );
      })}

      <rect
        x={w < 12 ? cx - 6 : x}
        y={h < 12 ? cy - 6 : y}
        width={Math.max(w, 12)}
        height={Math.max(h, 12)}
        fill="rgba(232,122,53,0.04)"
        style={{ cursor: "move" }}
        onPointerDown={onStartMove}
      />

      <rect
        x={x}
        y={y}
        width={Math.max(w, 1)}
        height={Math.max(h, 1)}
        fill="none"
        stroke={GUIDE_CASING}
        strokeWidth={2.8}
        strokeDasharray="4 3"
        pointerEvents="none"
      />
      <rect
        x={x}
        y={y}
        width={Math.max(w, 1)}
        height={Math.max(h, 1)}
        fill="none"
        stroke="var(--accent)"
        strokeWidth={1.2}
        strokeDasharray="4 3"
        pointerEvents="none"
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
