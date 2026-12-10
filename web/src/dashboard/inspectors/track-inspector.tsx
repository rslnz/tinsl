import type { DecorTrack, PathPoint, Point2D, StageSize } from "@tinsl/shared";
import type { TrackPatchEntry } from "../stage/handles-overlay.js";
import type { SelectedVertex } from "../stage/stage-geometry.js";
import { SIDE_LABELS } from "../state/presets.js";
import { Card } from "../ui/card.js";
import { FieldRow } from "../ui/field-row.js";
import { ICON_SIZE, IconFrame, IconLine, IconReset, IconSmoothCurve } from "../ui/icons.js";
import { InlineRename } from "../ui/inline-rename.js";
import { SideMaskIcon } from "../ui/side-mask-icon.js";
import { SideRingPicker } from "../ui/side-ring-picker.js";
import { Switch } from "../ui/switch.js";
import {
  ActiveEffectPanel,
  type EffectsStackProps,
  InspectorTabBar,
  useInspectorTabs,
} from "./effects-stack.js";
import styles from "./inspectors.module.css";
import { TrackTransformCard } from "./track-transform-card.js";
import { PointCard } from "./vertex-inspector.js";

export interface TrackInspectorProps {
  track: DecorTrack;
  selectedTracks: readonly DecorTrack[];
  selectedVertex: SelectedVertex | null;
  size: StageSize;
  effectsProps: Omit<EffectsStackProps, "tracks">;
  onSelectVertex: (vertex: SelectedVertex | null) => void;
  onUpdateTrack: (patch: Partial<DecorTrack>, record?: boolean) => void;
  onBatchUpdateTracks: (updates: readonly TrackPatchEntry[], record?: boolean) => void;
}

// Indexed 0=Top, 1=Right, 2=Bottom, 3=Left matching SideRingPicker
const LINE_POS_PRESETS: readonly PathPoint[][] = [
  [
    [0, 0, 1],
    [1, 0, 1],
  ],
  [
    [1, 0, 1],
    [1, 1, 1],
  ],
  [
    [0, 1, 1],
    [1, 1, 1],
  ],
  [
    [0, 0, 1],
    [0, 1, 1],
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
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return [Number(mx.toFixed(4)), Number(my.toFixed(4))];

  // Offset perpendicular to the segment toward canvas center so any 2-point line arcs visibly
  let nx = -dy / len;
  let ny = dx / len;
  const dot = nx * (0.5 - mx) + ny * (0.5 - my);
  if (dot < -1e-3 || (Math.abs(dot) <= 1e-3 && ny < 0)) {
    nx = -nx;
    ny = -ny;
  }

  const offset = Math.min(0.18, len * 0.22);
  const bx = Number(Math.max(0.04, Math.min(0.96, mx + nx * offset)).toFixed(4));
  const by = Number(Math.max(0.04, Math.min(0.96, my + ny * offset)).toFixed(4));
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
            <IconReset size={ICON_SIZE.sm} />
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
  const canMakeArc = pts.length === 2;

  const handleMakeArc = () => {
    if (pts.length !== 2 || !pts[0] || !pts[1]) return;
    const start: PathPoint = [pts[0][0], pts[0][1], 1];
    const end: PathPoint = [pts[1][0], pts[1][1], 1];
    onUpdateTrack({ smooth: true, points: [start, bowMidpoint(pts[0], pts[1]), end] }, true);
  };

  return (
    <>
      <div className={styles.centeredControl}>
        <SideRingPicker
          activeMask={detectLinePosMask(pts)}
          onPick={(idx) => {
            const presetPts = LINE_POS_PRESETS[idx];
            if (presetPts) onUpdateTrack({ points: presetPts, closed: false, smooth: true }, true);
          }}
        />
      </div>
      <div className={styles.sliderStack}>
        {canMakeArc ? (
          <FieldRow label="Curve">
            <button type="button" className={styles.smallBtn} onClick={handleMakeArc}>
              <IconSmoothCurve size={ICON_SIZE.sm} />
              <span>Make Arc</span>
            </button>
          </FieldRow>
        ) : null}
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

function SingleTrackShapeCard({
  track,
  onUpdateTrack,
}: {
  track: DecorTrack;
  onUpdateTrack: (patch: Partial<DecorTrack>, record?: boolean) => void;
}) {
  const isEdges = track.kind === "edges";
  return (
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
  );
}

export function TrackInspector({
  track,
  selectedTracks,
  selectedVertex,
  size,
  effectsProps,
  onSelectVertex,
  onUpdateTrack,
  onBatchUpdateTracks,
}: TrackInspectorProps) {
  const multiCount = selectedTracks.length;
  const { slots, activeTab, setActiveTab, activeSlot, activeSlotIndex } =
    useInspectorTabs(selectedTracks);
  const activeVertexIndex =
    multiCount === 1 &&
    track.kind === "path" &&
    selectedVertex?.trackId === track.id &&
    track.points?.[selectedVertex.index]
      ? selectedVertex.index
      : null;

  return (
    <div className={styles.inspectorLayout}>
      <div className={styles.inspectorHeader}>
        {multiCount > 1 ? (
          <div className={styles.inspectorTitle}>
            <IconLine size={ICON_SIZE.sm} />
            <span>Selected lines · {multiCount}</span>
          </div>
        ) : (
          <div className={styles.inspectorTitle}>
            {track.kind === "edges" ? (
              <IconFrame size={ICON_SIZE.sm} />
            ) : (
              <IconLine size={ICON_SIZE.sm} />
            )}
            <InlineRename
              value={track.name ?? ""}
              placeholder={track.kind === "edges" ? "Frame" : "Line"}
              onCommit={(name) => onUpdateTrack({ name }, true)}
              ariaLabel="Element name"
            />
          </div>
        )}

        <InspectorTabBar
          tracks={selectedTracks}
          slots={slots}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onAddEffect={effectsProps.onAddEffect}
        />
      </div>

      <div className={styles.inspectorBody}>
        {activeSlot ? (
          <ActiveEffectPanel
            key={activeSlot.key}
            slot={activeSlot}
            slotIndex={activeSlotIndex}
            slotCount={slots.length}
            totalLines={multiCount}
            {...effectsProps}
          />
        ) : (
          <>
            {activeVertexIndex !== null ? (
              <PointCard
                track={track}
                vertexIndex={activeVertexIndex}
                size={size}
                onUpdateTrack={onUpdateTrack}
                onSelectVertex={onSelectVertex}
              />
            ) : null}
            {multiCount === 1 ? (
              <SingleTrackShapeCard track={track} onUpdateTrack={onUpdateTrack} />
            ) : null}
            <TrackTransformCard
              tracks={selectedTracks}
              size={size}
              onBatchUpdateTracks={onBatchUpdateTracks}
            />
          </>
        )}
      </div>
    </div>
  );
}
