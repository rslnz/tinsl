import type { DecorTrack, PathPoint, Point2D } from "@tinsl/shared";
import type { SelectedVertex } from "../stage/stage-geometry.js";
import { SIDE_LABELS } from "../state/presets.js";
import { Card } from "../ui/card.js";
import { FieldRow } from "../ui/field-row.js";
import {
  ICON_SIZE,
  IconBulb,
  IconFrame,
  IconIcicle,
  IconLine,
  IconPlus,
  IconReset,
  IconSnowCap,
  IconTinsel,
} from "../ui/icons.js";
import { SideMaskIcon } from "../ui/side-mask-icon.js";
import { Switch } from "../ui/switch.js";
import styles from "./inspectors.module.css";
import { TrackVertexCard } from "./track-vertex-card.js";

export interface TrackInspectorProps {
  track: DecorTrack;
  selectedTracks: readonly DecorTrack[];
  selectedVertex: SelectedVertex | null;
  onSelectVertex: (vertex: SelectedVertex | null) => void;
  onUpdateTrack: (patch: Partial<DecorTrack>, record?: boolean) => void;
  onAddEffect: (kind: "lights" | "tinsel" | "cap" | "icicles") => void;
}

const EFFECT_BUTTONS = [
  ["lights", "Lights", <IconBulb key="b" size={ICON_SIZE.sm} />],
  ["tinsel", "Tinsel", <IconTinsel key="t" size={ICON_SIZE.sm} />],
  ["cap", "Snow Cap", <IconSnowCap key="c" size={ICON_SIZE.sm} />],
  ["icicles", "Icicles", <IconIcicle key="i" size={ICON_SIZE.sm} />],
] as const;

const LINE_POS_PRESETS: ReadonlyArray<readonly [string, number, PathPoint[]]> = [
  [
    "Top",
    1,
    [
      [0, 0],
      [1, 0],
    ],
  ],
  [
    "Bottom",
    4,
    [
      [0, 1],
      [1, 1],
    ],
  ],
  [
    "Left",
    8,
    [
      [0, 0],
      [0, 1],
    ],
  ],
  [
    "Right",
    2,
    [
      [1, 0],
      [1, 1],
    ],
  ],
];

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

export function TrackInspector({
  track,
  selectedTracks,
  selectedVertex,
  onSelectVertex,
  onUpdateTrack,
  onAddEffect,
}: TrackInspectorProps) {
  const multiCount = selectedTracks.length;
  const isEdges = track.kind === "edges";
  const edges = track.edges ?? 15;
  const pts = track.points ?? [];
  const canClose = pts.length >= 3;

  const activeVertexIdx =
    !isEdges && selectedVertex?.trackId === track.id && pts[selectedVertex.index]
      ? selectedVertex.index
      : null;

  const toggleSide = (idx: number) => {
    onUpdateTrack({ edges: edges ^ (1 << idx) }, true);
  };

  const handleToggleSmooth = (smooth: boolean) => {
    if (smooth && pts.length === 2 && pts[0] && pts[1]) {
      onUpdateTrack({ smooth: true, points: [pts[0], bowMidpoint(pts[0], pts[1]), pts[1]] }, true);
      return;
    }
    onUpdateTrack({ smooth }, true);
  };

  return (
    <div className={styles.stack}>
      {multiCount > 1 ? (
        <Card title={`Selected lines · ${multiCount}`} icon={<IconLine size={ICON_SIZE.sm} />}>
          <FieldRow label="Add an effect below to apply to all selected lines" />
        </Card>
      ) : (
        <Card
          title="Element"
          icon={isEdges ? <IconFrame size={ICON_SIZE.sm} /> : <IconLine size={ICON_SIZE.sm} />}
        >
          <input
            type="text"
            className={styles.textInput}
            aria-label="Element name"
            placeholder={isEdges ? "Frame" : "Line"}
            value={track.name ?? ""}
            onChange={(e) => onUpdateTrack({ name: e.target.value }, false)}
            onBlur={(e) => onUpdateTrack({ name: e.target.value }, true)}
          />

          {isEdges ? (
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
                        onClick={() => toggleSide(idx)}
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
          ) : (
            <>
              <div className={styles.fieldGroup}>
                <FieldRow label="Position" />
                <div className={styles.sideBarFour}>
                  {LINE_POS_PRESETS.map(([label, mask, presetPts]) => (
                    <button
                      key={label}
                      type="button"
                      title={label}
                      className={styles.sideBtn}
                      onClick={() => onUpdateTrack({ points: presetPts, closed: false }, true)}
                    >
                      <SideMaskIcon mask={mask} />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className={styles.sliderStack}>
                <FieldRow label="Closed Loop">
                  <Switch
                    label="Closed loop"
                    checked={Boolean(track.closed)}
                    disabled={!canClose}
                    onChange={(closed) => onUpdateTrack({ closed }, true)}
                  />
                </FieldRow>
                <FieldRow label="Smooth Curve">
                  <Switch
                    label="Smooth curve"
                    checked={Boolean(track.smooth)}
                    onChange={handleToggleSmooth}
                  />
                </FieldRow>
              </div>
            </>
          )}
        </Card>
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
