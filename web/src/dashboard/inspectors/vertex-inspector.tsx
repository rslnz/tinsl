import type { DecorTrack, PathPoint, StageSize } from "@tinsl/shared";
import type { SelectedVertex } from "../stage/stage-geometry.js";
import { Card } from "../ui/card.js";
import { IconButton } from "../ui/icon-button.js";
import {
  ICON_SIZE,
  IconChevronLeft,
  IconCorner,
  IconScissors,
  IconSize,
  IconSmoothCurve,
  IconTrash,
} from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { Segmented } from "../ui/segmented.js";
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
  const canCut = Boolean(track.closed) && pts.length >= 3;
  const xPx = Math.round(activePt[0] * size.w);
  const yPx = Math.round(activePt[1] * size.h);

  const updatePoint = (nx: number, ny: number, record: boolean) => {
    const nextPts: PathPoint[] = pts.map((p, i) =>
      i !== vertexIndex ? p : p[2] ? [nx, ny, p[2]] : [nx, ny],
    );
    onUpdateTrack({ points: nextPts }, record);
  };

  const setVertexSharp = (sharp: boolean) => {
    const nextPts: PathPoint[] = pts.map((p, i) =>
      i !== vertexIndex ? p : sharp ? [p[0], p[1], 1] : [p[0], p[1]],
    );
    onUpdateTrack({ points: nextPts }, true);
  };

  const cutLoopHere = () => {
    if (!canCut) return;
    const rotated = [...pts.slice(vertexIndex), ...pts.slice(0, vertexIndex)];
    const first = rotated[0];
    if (!first) return;
    const endCopy: PathPoint = first[2] ? [first[0], first[1], first[2]] : [first[0], first[1]];
    onUpdateTrack({ points: [...rotated, endCopy], closed: false }, true);
    onSelectVertex({ trackId: track.id, index: 0 });
  };

  const deleteVertex = () => {
    if (pts.length <= 2) return;
    onUpdateTrack({ points: pts.filter((_, i) => i !== vertexIndex) }, true);
    onSelectVertex(null);
  };

  return (
    <div className={styles.stack}>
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

          {canCut || pts.length > 2 ? (
            <div className={styles.headerActions}>
              {canCut ? (
                <button
                  type="button"
                  className={styles.smallBtn}
                  title="Open closed loop at this vertex"
                  onClick={cutLoopHere}
                >
                  <IconScissors size={ICON_SIZE.xs} />
                  <span>Cut</span>
                </button>
              ) : null}
              {pts.length > 2 ? (
                <button
                  type="button"
                  className={styles.smallBtn}
                  title="Delete vertex"
                  onClick={deleteVertex}
                >
                  <IconTrash size={ICON_SIZE.xs} />
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <Card title="Position" icon={<IconSize size={ICON_SIZE.sm} />}>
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
          <Segmented<"smooth" | "corner">
            value={activePt[2] ? "corner" : "smooth"}
            options={[
              { value: "smooth", label: "Smooth", icon: <IconSmoothCurve size={ICON_SIZE.xs} /> },
              { value: "corner", label: "Corner", icon: <IconCorner size={ICON_SIZE.xs} /> },
            ]}
            onChange={(v) => setVertexSharp(v === "corner")}
          />
        </Card>
      ) : null}
    </div>
  );
}
