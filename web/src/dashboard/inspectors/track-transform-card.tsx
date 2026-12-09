import type { DecorTrack, PathPoint, StageSize } from "@tinsl/shared";
import type { TrackPatchEntry } from "../stage/handles-overlay.js";
import {
  buildMoveGroupSnapshot,
  computeTracksBounds,
  translateMoveGroup,
} from "../stage/stage-geometry.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { ICON_SIZE, IconTransform } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import styles from "./inspectors.module.css";

export interface TrackTransformCardProps {
  tracks: readonly DecorTrack[];
  size: StageSize;
  defaultOpen?: boolean;
  onBatchUpdateTracks: (updates: readonly TrackPatchEntry[], record?: boolean) => void;
}

function roundNorm(val: number): number {
  return Number(Math.max(0, Math.min(1, val)).toFixed(4));
}

function scaleAxis(
  tracks: readonly DecorTrack[],
  oldMin: number,
  oldSpan: number,
  nextSpan: number,
  axis: 0 | 1,
): TrackPatchEntry[] {
  const nextMin = Math.max(0, Math.min(oldMin, 1 - nextSpan));
  const updates: TrackPatchEntry[] = [];
  for (const track of tracks) {
    if (track.kind !== "path" || !track.points?.length) continue;
    const points: PathPoint[] = track.points.map((pt) => {
      const scaled = roundNorm(nextMin + ((pt[axis] - oldMin) / oldSpan) * nextSpan);
      const nx = axis === 0 ? scaled : pt[0];
      const ny = axis === 1 ? scaled : pt[1];
      return pt[2] ? [nx, ny, pt[2]] : [nx, ny];
    });
    updates.push({ trackId: track.id, patch: { points } });
  }
  return updates;
}

export function TrackTransformCard({
  tracks,
  size,
  defaultOpen = true,
  onBatchUpdateTracks,
}: TrackTransformCardProps) {
  const pathTracks = tracks.filter((t) => t.kind === "path" && t.points?.length);
  const bounds = computeTracksBounds(pathTracks, size.w, size.h);
  if (!bounds || pathTracks.length === 0) return null;

  const spanX = bounds.maxX - bounds.minX;
  const spanY = bounds.maxY - bounds.minY;
  const xPx = Math.round(bounds.minX * size.w);
  const yPx = Math.round(bounds.minY * size.h);
  const wPx = Math.round(spanX * size.w);
  const hPx = Math.round(spanY * size.h);
  const trackIds = pathTracks.map((t) => t.id);

  const moveBy = (dxNorm: number, dyNorm: number, record: boolean) => {
    const snap = buildMoveGroupSnapshot(pathTracks, trackIds, size.w, size.h);
    if (!snap) return;
    const moved = translateMoveGroup(snap, dxNorm, dyNorm);
    onBatchUpdateTracks(
      moved.map((m) => ({ trackId: m.trackId, patch: { points: m.points } })),
      record,
    );
  };

  const setWidthPx = (nextW: number, record: boolean) => {
    if (spanX <= 1e-4) return;
    const nextSpan = Math.max(0.02, Math.min(1, nextW / Math.max(1, size.w)));
    onBatchUpdateTracks(scaleAxis(pathTracks, bounds.minX, spanX, nextSpan, 0), record);
  };

  const setHeightPx = (nextH: number, record: boolean) => {
    if (spanY <= 1e-4) return;
    const nextSpan = Math.max(0.02, Math.min(1, nextH / Math.max(1, size.h)));
    onBatchUpdateTracks(scaleAxis(pathTracks, bounds.minY, spanY, nextSpan, 1), record);
  };

  return (
    <AccordionCard
      title="Transform"
      icon={<IconTransform size={ICON_SIZE.sm} />}
      defaultOpen={defaultOpen}
    >
      <div className={styles.pairGrid}>
        <ScrubBar
          label="X"
          value={xPx}
          min={0}
          max={Math.max(1, size.w - wPx)}
          step={1}
          unit="px"
          disabled={size.w - wPx <= 0}
          onChange={(v) => moveBy((v - xPx) / Math.max(1, size.w), 0, false)}
          onCommit={(v) => moveBy((v - xPx) / Math.max(1, size.w), 0, true)}
        />
        <ScrubBar
          label="Y"
          value={yPx}
          min={0}
          max={Math.max(1, size.h - hPx)}
          step={1}
          unit="px"
          disabled={size.h - hPx <= 0}
          onChange={(v) => moveBy(0, (v - yPx) / Math.max(1, size.h), false)}
          onCommit={(v) => moveBy(0, (v - yPx) / Math.max(1, size.h), true)}
        />
      </div>
      <div className={styles.pairGrid}>
        <ScrubBar
          label="W"
          value={wPx}
          min={Math.max(1, Math.round(size.w * 0.02))}
          max={size.w}
          step={1}
          unit="px"
          disabled={spanX <= 1e-4}
          onChange={(v) => setWidthPx(v, false)}
          onCommit={(v) => setWidthPx(v, true)}
        />
        <ScrubBar
          label="H"
          value={hPx}
          min={Math.max(1, Math.round(size.h * 0.02))}
          max={size.h}
          step={1}
          unit="px"
          disabled={spanY <= 1e-4}
          onChange={(v) => setHeightPx(v, false)}
          onCommit={(v) => setHeightPx(v, true)}
        />
      </div>
    </AccordionCard>
  );
}
