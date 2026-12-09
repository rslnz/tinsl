import type { DecorTrack } from "@tinsl/shared";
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
import { Switch } from "../ui/switch.js";
import styles from "./inspectors.module.css";

export interface TrackInspectorProps {
  track: DecorTrack;
  onUpdateTrack: (patch: Partial<DecorTrack>, record?: boolean) => void;
  onAddEffect: (kind: "lights" | "tinsel" | "cap" | "icicles") => void;
}

const EFFECT_BUTTONS = [
  ["lights", "Lights", <IconBulb key="b" size={ICON_SIZE.sm} />],
  ["tinsel", "Tinsel", <IconTinsel key="t" size={ICON_SIZE.sm} />],
  ["cap", "Snow Cap", <IconSnowCap key="c" size={ICON_SIZE.sm} />],
  ["icicles", "Icicles", <IconIcicle key="i" size={ICON_SIZE.sm} />],
] as const;

export function TrackInspector({ track, onUpdateTrack, onAddEffect }: TrackInspectorProps) {
  const isEdges = track.kind === "edges";
  const edges = track.edges ?? 15;

  const toggleSide = (idx: number) => {
    const next = edges ^ (1 << idx);
    if (next !== 0) onUpdateTrack({ edges: next }, true);
  };

  return (
    <div className={styles.stack}>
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
            <FieldRow label="Active Sides">
              <button
                type="button"
                className={styles.smallBtn}
                onClick={() =>
                  onUpdateTrack(
                    {
                      corners: [
                        [0, 0],
                        [1, 0],
                        [1, 1],
                        [0, 1],
                      ],
                    },
                    true,
                  )
                }
              >
                <IconReset size={ICON_SIZE.xs} />
                <span>Reset Corners</span>
              </button>
            </FieldRow>
            <div className={styles.sideBarFour}>
              {SIDE_LABELS.map((label, idx) => {
                const active = Boolean(edges & (1 << idx));
                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={active}
                    className={`${styles.sideBtn} ${active ? styles.sideBtnActive : ""}`}
                    onClick={() => toggleSide(idx)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <FieldRow label="Closed Loop">
              <Switch
                label="Closed loop"
                checked={Boolean(track.closed)}
                onChange={(closed) => onUpdateTrack({ closed }, true)}
              />
            </FieldRow>
            <FieldRow label="Smooth Curve">
              <Switch
                label="Smooth curve"
                checked={Boolean(track.smooth)}
                onChange={(smooth) => onUpdateTrack({ smooth }, true)}
              />
            </FieldRow>
          </>
        )}
      </Card>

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
