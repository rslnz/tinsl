import type { DecorTrack, PathPoint, StageSize } from "@tinsl/shared";
import type { SelectedVertex } from "../stage/stage-geometry.js";
import { Card } from "../ui/card.js";
import { ICON_SIZE, IconSmoothCurve, IconTrash } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import styles from "./inspectors.module.css";

export interface PointCardProps {
  track: DecorTrack;
  vertexIndex: number;
  size: StageSize;
  onUpdateTrack: (patch: Partial<DecorTrack>, record?: boolean) => void;
  onSelectVertex: (vertex: SelectedVertex | null) => void;
}

function roundNorm(val: number): number {
  return Number(Math.max(0, Math.min(1, val)).toFixed(4));
}

export function PointCard({
  track,
  vertexIndex,
  size,
  onUpdateTrack,
  onSelectVertex,
}: PointCardProps) {
  const pts = track.points ?? [];
  const activePt = pts[vertexIndex];
  if (!activePt) return null;

  const xPx = Math.round(activePt[0] * size.w);
  const yPx = Math.round(activePt[1] * size.h);
  const effectiveSharp = track.smooth ? (activePt[2] ?? 0) : 1;
  const roundnessPct = Math.round(Math.max(0, Math.min(1, 1 - effectiveSharp)) * 100);
  const canRound =
    pts.length >= 3 && (Boolean(track.closed) || (vertexIndex > 0 && vertexIndex < pts.length - 1));

  const updatePoint = (nx: number, ny: number, record: boolean) => {
    const nextPts: PathPoint[] = pts.map((p, i) =>
      i !== vertexIndex ? p : p[2] ? [nx, ny, p[2]] : [nx, ny],
    );
    onUpdateTrack({ points: nextPts }, record);
  };

  const setRoundness = (pct: number, record: boolean) => {
    const sharpness = Number(((100 - Math.max(0, Math.min(100, pct))) / 100).toFixed(2));
    const nextPts: PathPoint[] = pts.map((p, i) => {
      if (i === vertexIndex) return sharpness > 0 ? [p[0], p[1], sharpness] : [p[0], p[1]];
      // Preserve sharp corners on other vertices when upgrading a legacy non-smooth line
      return track.smooth ? p : [p[0], p[1], 1];
    });
    onUpdateTrack({ smooth: true, points: nextPts }, record);
  };

  const deleteVertex = () => {
    if (pts.length <= 2) return;
    onUpdateTrack({ points: pts.filter((_, i) => i !== vertexIndex) }, true);
    onSelectVertex(null);
  };

  return (
    <Card
      title={`Point ${vertexIndex + 1} of ${pts.length}`}
      icon={<IconSmoothCurve size={ICON_SIZE.sm} />}
      actions={
        pts.length > 2 ? (
          <button
            type="button"
            className={styles.smallBtn}
            title="Delete point"
            onClick={deleteVertex}
          >
            <IconTrash size={ICON_SIZE.xs} />
          </button>
        ) : undefined
      }
    >
      <div className={styles.pairGrid}>
        <ScrubBar
          label="X"
          value={xPx}
          min={0}
          max={size.w}
          step={1}
          unit="px"
          onChange={(v) => updatePoint(roundNorm(v / Math.max(1, size.w)), activePt[1], false)}
          onCommit={(v) => updatePoint(roundNorm(v / Math.max(1, size.w)), activePt[1], true)}
        />
        <ScrubBar
          label="Y"
          value={yPx}
          min={0}
          max={size.h}
          step={1}
          unit="px"
          onChange={(v) => updatePoint(activePt[0], roundNorm(v / Math.max(1, size.h)), false)}
          onCommit={(v) => updatePoint(activePt[0], roundNorm(v / Math.max(1, size.h)), true)}
        />
      </div>

      {canRound ? (
        <ScrubBar
          label="Roundness"
          icon={<IconSmoothCurve size={ICON_SIZE.sm} />}
          value={roundnessPct}
          defaultValue={0}
          min={0}
          max={100}
          step={1}
          unit="%"
          onChange={(v) => setRoundness(v, false)}
          onCommit={(v) => setRoundness(v, true)}
        />
      ) : null}
    </Card>
  );
}
