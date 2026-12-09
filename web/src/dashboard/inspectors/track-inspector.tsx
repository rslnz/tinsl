import type { DecorTrack } from "@tinsl/shared";
import { SIDE_LABELS } from "../state/presets.js";
import { Card, Switch } from "../ui/controls.js";
import {
  IconBulb,
  IconFrame,
  IconIcicle,
  IconLine,
  IconPlus,
  IconReset,
  IconSnowCap,
  IconTinsel,
} from "../ui/icons.js";
import styles from "./inspectors.module.css";

export interface TrackInspectorProps {
  track: DecorTrack;
  onUpdateTrack: (patch: Partial<DecorTrack>, record?: boolean) => void;
  onAddEffect: (kind: "lights" | "tinsel" | "cap" | "icicles") => void;
}

export function TrackInspector({ track, onUpdateTrack, onAddEffect }: TrackInspectorProps) {
  const isEdges = track.kind === "edges";
  const edges = track.edges ?? 15;

  const toggleSide = (idx: number) => {
    const bit = 1 << idx;
    const next = edges ^ bit;
    if (next === 0) return;
    onUpdateTrack({ edges: next }, true);
  };

  return (
    <div className={styles.stack}>
      <Card title="Element" icon={isEdges ? <IconFrame size={14} /> : <IconLine size={14} />}>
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
            <div className={styles.row}>
              <span className={styles.rowLabel}>Active Sides</span>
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
                <IconReset size={12} />
                <span>Reset Corners</span>
              </button>
            </div>
            <div
              className={styles.sideBar}
              style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}
            >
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
            <div className={styles.row}>
              <span className={styles.rowLabel}>Closed Loop</span>
              <Switch
                label="Closed loop"
                checked={Boolean(track.closed)}
                onChange={(closed) => onUpdateTrack({ closed }, true)}
              />
            </div>
            <div className={styles.row}>
              <span className={styles.rowLabel}>Smooth Curve</span>
              <Switch
                label="Smooth curve"
                checked={Boolean(track.smooth)}
                onChange={(smooth) => onUpdateTrack({ smooth }, true)}
              />
            </div>
          </>
        )}
      </Card>

      <Card title="Add Effect" icon={<IconPlus size={14} />}>
        <div className={styles.addGrid}>
          <button type="button" className={styles.presetBtn} onClick={() => onAddEffect("lights")}>
            <IconBulb size={14} />
            <span>Lights</span>
          </button>
          <button type="button" className={styles.presetBtn} onClick={() => onAddEffect("tinsel")}>
            <IconTinsel size={14} />
            <span>Tinsel</span>
          </button>
          <button type="button" className={styles.presetBtn} onClick={() => onAddEffect("cap")}>
            <IconSnowCap size={14} />
            <span>Snow Cap</span>
          </button>
          <button type="button" className={styles.presetBtn} onClick={() => onAddEffect("icicles")}>
            <IconIcicle size={14} />
            <span>Icicles</span>
          </button>
        </div>
      </Card>
    </div>
  );
}
