import type { BlinkDir, BlinkMode, BlinkTarget } from "@tinsl/shared";
import { ICON_SIZE, IconSpeed } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { Segmented } from "../ui/segmented.js";
import { type GarlandSubCardProps, readEffectValue } from "./effect-value.js";

export interface BlinkDetailControlsProps extends GarlandSubCardProps {
  modeVal: BlinkMode;
  hasFringe: boolean;
}

const DIR_OPTIONS = [
  { value: "right", label: "Left → Right" },
  { value: "left", label: "Right → Left" },
] as const;

const TARGET_OPTIONS = [
  { value: "bulb", label: "Per Bulb" },
  { value: "strand", label: "Per Strand" },
] as const;

export function BlinkDetailControls({
  effect,
  side,
  modeVal,
  hasFringe,
  onUpdate,
  onResetSideKey,
}: BlinkDetailControlsProps) {
  const cycles = readEffectValue(effect, side, "cycles");
  const depth = readEffectValue(effect, side, "depth");
  const blinkSmooth = readEffectValue(effect, side, "blinkSmooth");
  const blinkDuty = readEffectValue(effect, side, "blinkDuty");
  const blinkDir = readEffectValue(effect, side, "blinkDir");
  const blinkAngle = readEffectValue(effect, side, "blinkAngle");
  const blinkTarget = readEffectValue(effect, side, "blinkTarget");

  return (
    <>
      <ScrubBar
        label="Speed"
        icon={<IconSpeed size={ICON_SIZE.sm} />}
        value={cycles.value ?? 22}
        min={1}
        max={60}
        unit="/m"
        defaultValue={22}
        overridden={cycles.overridden}
        onChange={(v) => onUpdate({ cycles: v }, false)}
        onCommit={(v) => onUpdate({ cycles: v }, true)}
        onResetOverride={() => onResetSideKey("cycles")}
      />
      <ScrubBar
        label="Depth"
        value={depth.value ?? 56}
        min={0}
        max={100}
        unit="%"
        defaultValue={56}
        overridden={depth.overridden}
        onChange={(v) => onUpdate({ depth: v }, false)}
        onCommit={(v) => onUpdate({ depth: v }, true)}
        onResetOverride={() => onResetSideKey("depth")}
      />
      <ScrubBar
        label="Smoothness"
        value={blinkSmooth.value ?? 75}
        min={0}
        max={100}
        unit="%"
        defaultValue={75}
        overridden={blinkSmooth.overridden}
        onChange={(v) => onUpdate({ blinkSmooth: v }, false)}
        onCommit={(v) => onUpdate({ blinkSmooth: v }, true)}
        onResetOverride={() => onResetSideKey("blinkSmooth")}
      />
      <ScrubBar
        label="Duty Cycle"
        value={blinkDuty.value ?? 50}
        min={10}
        max={90}
        unit="%"
        defaultValue={50}
        overridden={blinkDuty.overridden}
        onChange={(v) => onUpdate({ blinkDuty: v }, false)}
        onCommit={(v) => onUpdate({ blinkDuty: v }, true)}
        onResetOverride={() => onResetSideKey("blinkDuty")}
      />

      {modeVal === "wave" && !hasFringe ? (
        <Segmented<BlinkDir>
          value={blinkDir.value ?? "right"}
          options={DIR_OPTIONS}
          onChange={(v) => onUpdate({ blinkDir: v }, true)}
        />
      ) : null}

      {modeVal === "wave" && hasFringe ? (
        <ScrubBar
          label="Wave Angle"
          value={blinkAngle.value ?? 0}
          min={0}
          max={360}
          step={5}
          unit="°"
          defaultValue={0}
          overridden={blinkAngle.overridden}
          onChange={(v) => onUpdate({ blinkAngle: v }, false)}
          onCommit={(v) => onUpdate({ blinkAngle: v }, true)}
          onResetOverride={() => onResetSideKey("blinkAngle")}
        />
      ) : null}

      {hasFringe && (modeVal === "alternate" || modeVal === "random") ? (
        <Segmented<BlinkTarget>
          value={blinkTarget.value ?? "bulb"}
          options={TARGET_OPTIONS}
          onChange={(v) => onUpdate({ blinkTarget: v }, true)}
        />
      ) : null}
    </>
  );
}
