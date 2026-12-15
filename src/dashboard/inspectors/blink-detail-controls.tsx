import type { BlinkDir, BlinkMode, BlinkTarget } from "../../shared/index.js";
import { ChoiceSelect } from "../ui/choice-select.js";
import {
  ICON_SIZE,
  IconArrowLeft,
  IconArrowRight,
  IconCheckerboard,
  IconCurtain,
} from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { effectSlider, type GarlandSubCardProps, readEffectValue } from "./effect-value.js";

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

export function BlinkDetailControls(props: BlinkDetailControlsProps) {
  const { effect, side, modeVal, hasFringe, onUpdate } = props;

  const blinkDir = readEffectValue(effect, side, "blinkDir");
  const blinkTarget = readEffectValue(effect, side, "blinkTarget");
  const fringeBulbs = readEffectValue(effect, side, "fringeBulbs").value ?? 4;
  const defaultTarget: BlinkTarget = modeVal === "alternate" ? "strand" : "bulb";
  const showTargetToggle = canPickBlinkTarget(modeVal, hasFringe, fringeBulbs);

  return (
    <>
      {modeVal === "wave" && !hasFringe ? (
        <ChoiceSelect<BlinkDir>
          label="Direction"
          mixed={effect.mixed?.includes("blinkDir")}
          value={blinkDir.value ?? "right"}
          options={DIR_OPTIONS}
          onChange={(v) => onUpdate({ blinkDir: v }, true)}
        />
      ) : null}

      {modeVal === "wave" && hasFringe ? (
        <ScrubBar
          label="Wave Angle"
          {...effectSlider(props, "blinkAngle", 0)}
          min={0}
          max={345}
          step={15}
          unit="°"
        />
      ) : null}

      {showTargetToggle ? (
        <ChoiceSelect<BlinkTarget>
          label="Pattern"
          mixed={effect.mixed?.includes("blinkTarget")}
          value={blinkTarget.value ?? defaultTarget}
          options={TARGET_OPTIONS}
          onChange={(v) => onUpdate({ blinkTarget: v }, true)}
        />
      ) : null}
    </>
  );
}
