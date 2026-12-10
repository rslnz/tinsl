import type { BlinkDir, BlinkMode, BlinkTarget } from "../../shared/index.js";
import { FieldRow } from "../ui/field-row.js";
import {
  ICON_SIZE,
  IconAngle,
  IconArrowLeft,
  IconArrowRight,
  IconCheckerboard,
  IconCurtain,
} from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { Segmented } from "../ui/segmented.js";
import { type GarlandSubCardProps, readEffectValue } from "./effect-value.js";
import styles from "./inspectors.module.css";

export interface BlinkDetailControlsProps extends GarlandSubCardProps {
  modeVal: BlinkMode;
  hasFringe: boolean;
}

const DIR_OPTIONS = [
  { value: "right", label: "Forward", icon: <IconArrowRight size={ICON_SIZE.sm} /> },
  { value: "left", label: "Reverse", icon: <IconArrowLeft size={ICON_SIZE.sm} /> },
] as const;

const TARGET_OPTIONS = [
  { value: "strand", label: "Per Strand", icon: <IconCurtain size={ICON_SIZE.sm} /> },
  { value: "bulb", label: "Checkerboard", icon: <IconCheckerboard size={ICON_SIZE.sm} /> },
] as const;

function canPickBlinkTarget(modeVal: BlinkMode, hasFringe: boolean, fringeBulbs: number): boolean {
  return hasFringe && fringeBulbs > 1 && (modeVal === "alternate" || modeVal === "random");
}

export function BlinkDetailControls({
  effect,
  side,
  modeVal,
  hasFringe,
  onUpdate,
  onResetSideKey,
}: BlinkDetailControlsProps) {
  const blinkDir = readEffectValue(effect, side, "blinkDir");
  const blinkAngle = readEffectValue(effect, side, "blinkAngle");
  const blinkTarget = readEffectValue(effect, side, "blinkTarget");
  const fringeBulbs = readEffectValue(effect, side, "fringeBulbs").value ?? 4;
  const defaultTarget: BlinkTarget = modeVal === "alternate" ? "strand" : "bulb";
  const showTargetToggle = canPickBlinkTarget(modeVal, hasFringe, fringeBulbs);

  return (
    <>
      {modeVal === "wave" && !hasFringe ? (
        <div className={styles.fieldGroup}>
          <FieldRow label="Direction" />
          <Segmented<BlinkDir>
            value={blinkDir.value ?? "right"}
            options={DIR_OPTIONS}
            onChange={(v) => onUpdate({ blinkDir: v }, true)}
          />
        </div>
      ) : null}

      {modeVal === "wave" && hasFringe ? (
        <ScrubBar
          label="Wave Angle"
          icon={<IconAngle size={ICON_SIZE.sm} />}
          value={blinkAngle.value ?? 0}
          min={0}
          max={345}
          step={15}
          unit="°"
          defaultValue={0}
          overridden={blinkAngle.overridden}
          onChange={(v) => onUpdate({ blinkAngle: v }, false)}
          onCommit={(v) => onUpdate({ blinkAngle: v }, true)}
          onResetOverride={() => onResetSideKey("blinkAngle")}
        />
      ) : null}

      {showTargetToggle ? (
        <div className={styles.fieldGroup}>
          <FieldRow label="Pattern" />
          <Segmented<BlinkTarget>
            value={blinkTarget.value ?? defaultTarget}
            options={TARGET_OPTIONS}
            onChange={(v) => onUpdate({ blinkTarget: v }, true)}
          />
        </div>
      ) : null}
    </>
  );
}
