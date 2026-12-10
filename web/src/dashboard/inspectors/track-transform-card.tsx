import type { DecorTrack, PathPoint, StageSize } from "@tinsl/shared";
import type { TrackPatchEntry } from "../stage/handles-overlay.js";
import {
  buildMoveGroupSnapshot,
  computeTracksBounds,
  translateMoveGroup,
} from "../stage/stage-geometry.js";
import { AccordionCard } from "../ui/accordion-card.js";
import {
  ICON_SIZE,
  IconFlipH,
  IconFlipV,
  IconRotateCcw,
  IconRotateCw,
  IconTransform,
} from "../ui/icons.js";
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

function flipTracks(
  tracks: readonly DecorTrack[],
  minVal: number,
  maxVal: number,
  axis: 0 | 1,
): TrackPatchEntry[] {
  const sum = minVal + maxVal;
  const updates: TrackPatchEntry[] = [];
  for (const track of tracks) {
    if (track.kind !== "path" || !track.points?.length) continue;
    const points: PathPoint[] = track.points.map((pt) => {
      const nx = axis === 0 ? roundNorm(sum - pt[0]) : pt[0];
      const ny = axis === 1 ? roundNorm(sum - pt[1]) : pt[1];
      return pt[2] ? [nx, ny, pt[2]] : [nx, ny];
    });
    updates.push({ trackId: track.id, patch: { points } });
  }

  return updates;
}

function computePixelBounds(ptsList: Iterable<readonly PathPoint[]>) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pts of ptsList) {
    for (const pt of pts) {
      minX = Math.min(minX, pt[0]);
      maxX = Math.max(maxX, pt[0]);
      minY = Math.min(minY, pt[1]);
      maxY = Math.max(maxY, pt[1]);
    }
  }

  return Number.isFinite(minX) ? { minX, maxX, minY, maxY } : null;
}

function rotateTracks90(
  tracks: readonly DecorTrack[],
  size: StageSize,
  dir: 1 | -1,
): TrackPatchEntry[] {
  const w = Math.max(1, size.w);
  const h = Math.max(1, size.h);
  const pixelTracks = tracks
    .filter((t) => t.kind === "path" && t.points?.length)
    .map((t) => ({
      trackId: t.id,
      pts: (t.points ?? []).map(
        (pt): PathPoint => (pt[2] ? [pt[0] * w, pt[1] * h, pt[2]] : [pt[0] * w, pt[1] * h]),
      ),
    }));
  const srcBounds = computePixelBounds(pixelTracks.map((t) => t.pts));
  if (!srcBounds) return [];

  const cx = (srcBounds.minX + srcBounds.maxX) / 2;
  const cy = (srcBounds.minY + srcBounds.maxY) / 2;
  const rotated = pixelTracks.map(({ trackId, pts }) => ({
    trackId,
    pts: pts.map((pt): PathPoint => {
      const rx = cx - dir * (pt[1] - cy);
      const ry = cy + dir * (pt[0] - cx);
      return pt[2] ? [rx, ry, pt[2]] : [rx, ry];
    }),
  }));
  const rBounds = computePixelBounds(rotated.map((t) => t.pts));
  if (!rBounds) return [];

  // Fit rotated bounds back inside [0..w, 0..h] preserving aspect ratio
  const rW = rBounds.maxX - rBounds.minX;
  const rH = rBounds.maxY - rBounds.minY;
  const fitScale = Math.min(1, rW > 1e-4 ? w / rW : 1, rH > 1e-4 ? h / rH : 1);
  const sMinX = cx + (rBounds.minX - cx) * fitScale;
  const sMaxX = cx + (rBounds.maxX - cx) * fitScale;
  const sMinY = cy + (rBounds.minY - cy) * fitScale;
  const sMaxY = cy + (rBounds.maxY - cy) * fitScale;
  const shiftX = sMinX < 0 ? -sMinX : sMaxX > w ? w - sMaxX : 0;
  const shiftY = sMinY < 0 ? -sMinY : sMaxY > h ? h - sMaxY : 0;

  return rotated.map(({ trackId, pts }) => ({
    trackId,
    patch: {
      points: pts.map((pt) => {
        const nx = roundNorm((cx + (pt[0] - cx) * fitScale + shiftX) / w);
        const ny = roundNorm((cy + (pt[1] - cy) * fitScale + shiftY) / h);
        return pt[2] ? [nx, ny, pt[2]] : [nx, ny];
      }),
    },
  }));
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
      <div className={styles.transformActions}>
        <button
          type="button"
          className={styles.transformBtn}
          title="Rotate 90° counter-clockwise"
          aria-label="Rotate 90 degrees counter-clockwise"
          onClick={() => onBatchUpdateTracks(rotateTracks90(pathTracks, size, -1), true)}
        >
          <IconRotateCcw size={ICON_SIZE.sm} />
        </button>
        <button
          type="button"
          className={styles.transformBtn}
          title="Rotate 90° clockwise"
          aria-label="Rotate 90 degrees clockwise"
          onClick={() => onBatchUpdateTracks(rotateTracks90(pathTracks, size, 1), true)}
        >
          <IconRotateCw size={ICON_SIZE.sm} />
        </button>
        <button
          type="button"
          className={styles.transformBtn}
          title="Flip horizontal"
          aria-label="Flip horizontal"
          onClick={() =>
            onBatchUpdateTracks(flipTracks(pathTracks, bounds.minX, bounds.maxX, 0), true)
          }
        >
          <IconFlipH size={ICON_SIZE.sm} />
        </button>
        <button
          type="button"
          className={styles.transformBtn}
          title="Flip vertical"
          aria-label="Flip vertical"
          onClick={() =>
            onBatchUpdateTracks(flipTracks(pathTracks, bounds.minY, bounds.maxY, 1), true)
          }
        >
          <IconFlipV size={ICON_SIZE.sm} />
        </button>
      </div>
    </AccordionCard>
  );
}
