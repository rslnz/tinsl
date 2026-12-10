import type { DecorTrack, PathPoint, Point2D, StageSize } from "../../shared/index.js";
import type { TrackPatchEntry } from "../stage/handles-overlay.js";
import type { SelectedVertex } from "../stage/stage-geometry.js";
import { SIDE_LABELS } from "../state/presets.js";
import { Button } from "../ui/button.js";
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
            <Button onClick={() => onUpdateTrack({ edges: 15 }, true)}>All</Button>
            <Button onClick={() => onUpdateTrack({ edges: 1 }, true)}>Top</Button>
            <Button onClick={() => onUpdateTrack({ edges: 10 }, true)}>Sides</Button>
          </div>
        </FieldRow>
        <div className={styles.sideBarFour}>
          {SIDE_LABELS.map((label, idx) => {
            const active = Boolean(edges & (1 << idx));
            return (
              <Button
                key={label}
                title={label}
                aria-label={label}
                aria-pressed={active}
                className={styles.sideBtn}
                variant={active ? "selected" : "neutral"}
                onClick={() => onUpdateTrack({ edges: edges ^ (1 << idx) }, true)}
              >
                <SideMaskIcon mask={1 << idx} />
              </Button>
            );
          })}
        </div>
      </div>
      <FieldRow label="Frame Shape">
        <div className={styles.headerActions}>
          <Button onClick={() => onUpdateTrack({ corners: RECT_CORNERS }, true)}>
            <IconReset size={ICON_SIZE.sm} />
            <span>Rect</span>
          </Button>
          <Button onClick={() => onUpdateTrack({ corners: TRAPEZOID_CORNERS }, true)}>
            Trapezoid
          </Button>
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
      <FieldRow label="Closed Loop">
        <Switch
          label="Closed loop"
          checked={Boolean(track.closed)}
          disabled={!canClose}
          onChange={(closed) => onUpdateTrack({ closed }, true)}
        />
      </FieldRow>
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
