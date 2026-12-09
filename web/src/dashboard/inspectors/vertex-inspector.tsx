import type { DecorTrack, PathPoint, StageSize } from "@tinsl/shared";
import type { SelectedVertex } from "../stage/stage-geometry.js";
import { Card } from "../ui/card.js";
import { IconButton } from "../ui/icon-button.js";
import { ICON_SIZE, IconChevronLeft, IconSize, IconSmoothCurve, IconTrash } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import styles from "./inspectors.module.css";

export interface VertexInspectorProps {
  track: DecorTrack;
  vertexIndex: number;
  size: StageSize;
  onUpdateTrack: (patch: Partial<DecorTrack>, record?: boolean) => void;
  onSelectVertex: (vertex: SelectedVertex | null) => void;
}

function roundNorm(val: number): number {
  return Number(Math.max(0, Math.min(1, val)).toFixed(4));
}

export function VertexInspector({
  track,
  vertexIndex,
  size,
  onUpdateTrack,
  onSelectVertex,
}: VertexInspectorProps) {
  const pts = track.points ?? [];
  const activePt = pts[vertexIndex];
  if (!activePt) return null;

  const trackLabel = track.name?.trim() || "Line";
  const xPx = Math.round(activePt[0] * size.w);
  const yPx = Math.round(activePt[1] * size.h);
  const roundnessPct = Math.round(Math.max(0, Math.min(1, 1 - (activePt[2] ?? 0))) * 100);

  const updatePoint = (nx: number, ny: number, record: boolean) => {
    const nextPts: PathPoint[] = pts.map((p, i) =>
      i !== vertexIndex ? p : p[2] ? [nx, ny, p[2]] : [nx, ny],
    );
    onUpdateTrack({ points: nextPts }, record);
  };

  const setRoundness = (pct: number, record: boolean) => {
    const sharpness = Number(((100 - Math.max(0, Math.min(100, pct))) / 100).toFixed(2));
    const nextPts: PathPoint[] = pts.map((p, i) =>
      i !== vertexIndex ? p : sharpness > 0 ? [p[0], p[1], sharpness] : [p[0], p[1]],
    );
    onUpdateTrack({ points: nextPts }, record);
  };

  const deleteVertex = () => {
    if (pts.length <= 2) return;
    onUpdateTrack({ points: pts.filter((_, i) => i !== vertexIndex) }, true);
    onSelectVertex(null);
  };

  return (
    <div className={styles.inspectorLayout}>
      <div className={styles.inspectorHeader}>
        <div className={styles.inspectorTitleRow}>
          <div className={styles.inspectorTitle}>
            <IconButton title={`Back to ${trackLabel}`} onClick={() => onSelectVertex(null)}>
              <IconChevronLeft size={ICON_SIZE.sm} />
            </IconButton>
            <span>
              Point {vertexIndex + 1} of {pts.length}
            </span>
          </div>

          {pts.length > 2 ? (
            <button
              type="button"
              className={styles.smallBtn}
              title="Delete vertex"
              onClick={deleteVertex}
            >
              <IconTrash size={ICON_SIZE.sm} />
            </button>
          ) : null}
        </div>
      </div>

      <div className={styles.inspectorBody}>
        <Card title="Transform" icon={<IconSize size={ICON_SIZE.sm} />}>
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
        </Card>

        {track.smooth ? (
          <Card title="Corner" icon={<IconSmoothCurve size={ICON_SIZE.sm} />}>
            <ScrubBar
              label="Roundness"
              icon={<IconSmoothCurve size={ICON_SIZE.sm} />}
              value={roundnessPct}
              defaultValue={100}
              min={0}
              max={100}
              step={1}
              unit="%"
              onChange={(v) => setRoundness(v, false)}
              onCommit={(v) => setRoundness(v, true)}
            />
          </Card>
        ) : null}
      </div>
    </div>
  );
}
