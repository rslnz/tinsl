import type { DecorTrack, PathPoint } from "@tinsl/shared";
import { Card } from "../ui/card.js";
import { FieldRow } from "../ui/field-row.js";
import { ICON_SIZE, IconCorner, IconLine, IconSmoothCurve, IconTrash } from "../ui/icons.js";
import { Segmented } from "../ui/segmented.js";
import styles from "./inspectors.module.css";

export interface TrackVertexCardProps {
  track: DecorTrack;
  vertexIndex: number;
  onUpdateTrack: (patch: Partial<DecorTrack>, record?: boolean) => void;
  onClearVertex: () => void;
}

export function TrackVertexCard({
  track,
  vertexIndex,
  onUpdateTrack,
  onClearVertex,
}: TrackVertexCardProps) {
  const pts = track.points ?? [];
  const activePt = pts[vertexIndex];
  if (!activePt) return null;

  const setVertexSharp = (sharp: boolean) => {
    const nextPts: PathPoint[] = pts.map((p, i) =>
      i !== vertexIndex ? p : sharp ? [p[0], p[1], 1] : [p[0], p[1]],
    );
    onUpdateTrack({ points: nextPts }, true);
  };

  const deleteVertex = () => {
    if (pts.length <= 2) return;
    onUpdateTrack({ points: pts.filter((_, i) => i !== vertexIndex) }, true);
    onClearVertex();
  };

  return (
    <Card
      title={`Point ${vertexIndex + 1} of ${pts.length}`}
      icon={<IconLine size={ICON_SIZE.sm} />}
      actions={
        pts.length > 2 ? (
          <button type="button" className={styles.smallBtn} onClick={deleteVertex}>
            <IconTrash size={ICON_SIZE.xs} />
            <span>Delete</span>
          </button>
        ) : undefined
      }
    >
      {track.smooth ? (
        <Segmented<"smooth" | "corner">
          value={activePt[2] ? "corner" : "smooth"}
          options={[
            { value: "smooth", label: "Smooth", icon: <IconSmoothCurve size={ICON_SIZE.xs} /> },
            { value: "corner", label: "Corner", icon: <IconCorner size={ICON_SIZE.xs} /> },
          ]}
          onChange={(v) => setVertexSharp(v === "corner")}
        />
      ) : (
        <FieldRow label="Drag on stage or press Delete to remove" />
      )}
    </Card>
  );
}
