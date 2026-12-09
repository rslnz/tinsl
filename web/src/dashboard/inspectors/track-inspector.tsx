import type { DecorGroup, DecorTrack, PathPoint, Point2D } from "@tinsl/shared";
import type { SelectedVertex } from "../stage/stage-geometry.js";
import { SIDE_LABELS } from "../state/presets.js";
import { Card } from "../ui/card.js";
import { FieldRow } from "../ui/field-row.js";
import {
  ICON_SIZE,
  IconBulb,
  IconFolder,
  IconFrame,
  IconIcicle,
  IconLine,
  IconPlus,
  IconReset,
  IconSmoothCurve,
  IconSnowCap,
  IconTinsel,
} from "../ui/icons.js";
import { InlineRename } from "../ui/inline-rename.js";
import { SideMaskIcon } from "../ui/side-mask-icon.js";
import { SideRingPicker } from "../ui/side-ring-picker.js";
import { Switch } from "../ui/switch.js";
import styles from "./inspectors.module.css";
import { TrackVertexCard } from "./track-vertex-card.js";

export interface TrackInspectorProps {
  track: DecorTrack;
  selectedTracks: readonly DecorTrack[];
  selectedGroup: DecorGroup | null;
  selectedVertex: SelectedVertex | null;
  onSelectVertex: (vertex: SelectedVertex | null) => void;
  onUpdateTrack: (patch: Partial<DecorTrack>, record?: boolean) => void;
  onRenameGroup: (groupId: string, name: string) => void;
  onAddEffect: (kind: "lights" | "tinsel" | "cap" | "icicles") => void;
}

const EFFECT_BUTTONS = [
  ["lights", "Lights", <IconBulb key="b" size={ICON_SIZE.sm} />],
  ["tinsel", "Tinsel", <IconTinsel key="t" size={ICON_SIZE.sm} />],
  ["cap", "Snow Cap", <IconSnowCap key="c" size={ICON_SIZE.sm} />],
  ["icicles", "Icicles", <IconIcicle key="i" size={ICON_SIZE.sm} />],
] as const;

// Indexed 0=Top, 1=Right, 2=Bottom, 3=Left matching SideRingPicker
const LINE_POS_PRESETS: readonly PathPoint[][] = [
  [
    [0, 0],
    [1, 0],
  ],
  [
    [1, 0],
    [1, 1],
  ],
  [
    [0, 1],
    [1, 1],
  ],
  [
    [0, 0],
    [0, 1],
  ],
];

function detectLinePosMask(pts: readonly PathPoint[]): number {
  if (pts.length !== 2) return 0;
  const [a, b] = pts;
  if (!a || !b) return 0;
  for (let i = 0; i < LINE_POS_PRESETS.length; i++) {
    const preset = LINE_POS_PRESETS[i];
    if (!preset?.[0] || !preset[1]) continue;
    const [p0, p1] = preset;
    const same =
      Math.hypot(a[0] - p0[0], a[1] - p0[1]) < 0.01 &&
      Math.hypot(b[0] - p1[0], b[1] - p1[1]) < 0.01;
    const rev =
      Math.hypot(a[0] - p1[0], a[1] - p1[1]) < 0.01 &&
      Math.hypot(b[0] - p0[0], b[1] - p0[1]) < 0.01;
    if (same || rev) return 1 << i;
  }
  return 0;
}

const RECT_CORNERS: Point2D[] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

const TRAPEZOID_CORNERS: Point2D[] = [
  [0.12, 0],
  [0.88, 0],
  [1, 1],
  [0, 1],
];

function bowMidpoint(a: PathPoint, b: PathPoint): PathPoint {
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  // Nudge toward canvas center so a newly smoothed 2-point line immediately bends visibly
  const bx = Number((mx + (0.5 - mx) * 0.28).toFixed(4));
  const by = Number((my + (0.5 - my) * 0.28).toFixed(4));
  return [bx, by];
}

function EdgeShapeControls({
  edges,
  onUpdateTrack,
}: {
  edges: number;
  onUpdateTrack: (patch: Partial<DecorTrack>, record?: boolean) => void;
}) {
  return (
    <>
      <div className={styles.fieldGroup}>
        <FieldRow label="Active Sides">
          <div className={styles.headerActions}>
            <button
              type="button"
              className={styles.smallBtn}
              onClick={() => onUpdateTrack({ edges: 15 }, true)}
            >
              All
            </button>
            <button
              type="button"
              className={styles.smallBtn}
              onClick={() => onUpdateTrack({ edges: 1 }, true)}
            >
              Top
            </button>
            <button
              type="button"
              className={styles.smallBtn}
              onClick={() => onUpdateTrack({ edges: 10 }, true)}
            >
              Sides
            </button>
          </div>
        </FieldRow>
        <div className={styles.sideBarFour}>
          {SIDE_LABELS.map((label, idx) => {
            const active = Boolean(edges & (1 << idx));
            return (
              <button
                key={label}
                type="button"
                title={label}
                aria-label={label}
                aria-pressed={active}
                className={`${styles.sideBtn} ${active ? styles.sideBtnActive : ""}`}
                onClick={() => onUpdateTrack({ edges: edges ^ (1 << idx) }, true)}
              >
                <SideMaskIcon mask={1 << idx} />
              </button>
            );
          })}
        </div>
      </div>
      <FieldRow label="Frame Shape">
        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.smallBtn}
            onClick={() => onUpdateTrack({ corners: RECT_CORNERS }, true)}
          >
            <IconReset size={ICON_SIZE.xs} />
            <span>Rect</span>
          </button>
          <button
            type="button"
            className={styles.smallBtn}
            onClick={() => onUpdateTrack({ corners: TRAPEZOID_CORNERS }, true)}
          >
            Trapezoid
          </button>
        </div>
      </FieldRow>
    </>
  );
}

function PathShapeControls({
  track,
  onUpdateTrack,
}: {
  track: DecorTrack;
  onUpdateTrack: (patch: Partial<DecorTrack>, record?: boolean) => void;
}) {
  const pts = track.points ?? [];
  const canClose = pts.length >= 3;

  const handleToggleSmooth = (smooth: boolean) => {
    if (smooth && pts.length === 2 && pts[0] && pts[1]) {
      onUpdateTrack({ smooth: true, points: [pts[0], bowMidpoint(pts[0], pts[1]), pts[1]] }, true);
      return;
    }
    onUpdateTrack({ smooth }, true);
  };

  return (
    <>
      <div className={styles.centeredControl}>
        <SideRingPicker
          activeMask={detectLinePosMask(pts)}
          onPick={(idx) => {
            const presetPts = LINE_POS_PRESETS[idx];
            if (presetPts) onUpdateTrack({ points: presetPts, closed: false }, true);
          }}
        />
      </div>
      <div className={styles.sliderStack}>
        <FieldRow label="Smooth Curve">
          <Switch
            label="Smooth curve"
            checked={Boolean(track.smooth)}
            onChange={handleToggleSmooth}
          />
        </FieldRow>
        <FieldRow label="Closed Loop">
          <Switch
            label="Closed loop"
            checked={Boolean(track.closed)}
            disabled={!canClose}
            onChange={(closed) => onUpdateTrack({ closed }, true)}
          />
        </FieldRow>
      </div>
    </>
  );
}

function SingleTrackSection({
  track,
  onUpdateTrack,
}: {
  track: DecorTrack;
  onUpdateTrack: (patch: Partial<DecorTrack>, record?: boolean) => void;
}) {
  const isEdges = track.kind === "edges";
  const label = isEdges ? "Frame" : "Line";
  return (
    <>
      <div className={styles.inspectorHeader}>
        <div className={styles.inspectorTitle}>
          {isEdges ? <IconFrame size={ICON_SIZE.sm} /> : <IconLine size={ICON_SIZE.sm} />}
          <InlineRename
            value={track.name ?? ""}
            placeholder={label}
            onCommit={(name) => onUpdateTrack({ name }, true)}
            ariaLabel="Element name"
          />
        </div>
      </div>

      <Card
        title="Shape"
        icon={isEdges ? <IconFrame size={ICON_SIZE.sm} /> : <IconSmoothCurve size={ICON_SIZE.sm} />}
      >
        {isEdges ? (
          <EdgeShapeControls edges={track.edges ?? 15} onUpdateTrack={onUpdateTrack} />
        ) : (
          <PathShapeControls track={track} onUpdateTrack={onUpdateTrack} />
        )}
      </Card>
    </>
  );
}

export function TrackInspector({
  track,
  selectedTracks,
  selectedGroup,
  selectedVertex,
  onSelectVertex,
  onUpdateTrack,
  onRenameGroup,
  onAddEffect,
}: TrackInspectorProps) {
  const multiCount = selectedTracks.length;
  const pts = track.points ?? [];
  const activeVertexIdx =
    track.kind !== "edges" && selectedVertex?.trackId === track.id && pts[selectedVertex.index]
      ? selectedVertex.index
      : null;

  return (
    <div className={styles.stack}>
      {multiCount > 1 ? (
        <div className={styles.inspectorHeader}>
          <div className={styles.inspectorTitle}>
            {selectedGroup ? (
              <>
                <IconFolder size={ICON_SIZE.sm} />
                <InlineRename
                  value={selectedGroup.name}
                  placeholder="Group"
                  onCommit={(name) => onRenameGroup(selectedGroup.id, name)}
                  ariaLabel="Group name"
                />
              </>
            ) : (
              <>
                <IconLine size={ICON_SIZE.sm} />
                <span>Selected lines · {multiCount}</span>
              </>
            )}
          </div>
        </div>
      ) : (
        <SingleTrackSection track={track} onUpdateTrack={onUpdateTrack} />
      )}

      {multiCount === 1 && activeVertexIdx !== null ? (
        <TrackVertexCard
          track={track}
          vertexIndex={activeVertexIdx}
          onUpdateTrack={onUpdateTrack}
          onClearVertex={() => onSelectVertex(null)}
        />
      ) : null}

      <Card title="Add Effect" icon={<IconPlus size={ICON_SIZE.sm} />}>
        <div className={styles.addGrid}>
          {EFFECT_BUTTONS.map(([kind, label, icon]) => (
            <button
              key={kind}
              type="button"
              className={styles.presetBtn}
              onClick={() => onAddEffect(kind)}
            >
              {icon}
              <span>{label}</span>
            </button>
          ))}
        </div>
      </Card>
    </div>
  );
}
