import type { BlinkDir, BlinkMode, BlinkTarget } from "@tinsl/shared";
import { AccordionCard, Segmented } from "../ui/controls.js";
import { IconSparkles, IconSpeed, IconWave } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { type GarlandSubCardProps, readEffectValue } from "./garland-wire-cards.js";

function BlinkDetailControls({
  effect,
  side,
  modeVal,
  hasFringe,
  onUpdate,
  onResetSideKey,
}: GarlandSubCardProps & { modeVal: BlinkMode; hasFringe: boolean }) {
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
        icon={<IconSpeed size={14} />}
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
          options={[
            { value: "right", label: "Left → Right" },
            { value: "left", label: "Right → Left" },
          ]}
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
          options={[
            { value: "bulb", label: "Per Bulb" },
            { value: "strand", label: "Per Strand" },
          ]}
          onChange={(v) => onUpdate({ blinkTarget: v }, true)}
        />
      ) : null}
    </>
  );
}

export function AnimationCard({ effect, side, onUpdate, onResetSideKey }: GarlandSubCardProps) {
  const glow = readEffectValue(effect, side, "glow");
  const blinkMode = readEffectValue(effect, side, "blinkMode");
  const fringePct = readEffectValue(effect, side, "fringePct");
  const modeVal: BlinkMode = blinkMode.value ?? "wave";
  const hasFringe = (fringePct.value ?? 0) > 0;

  return (
    <AccordionCard title="Glow & Animation" icon={<IconWave size={14} />} defaultOpen>
      <ScrubBar
        label="Glow"
        icon={<IconSparkles size={14} />}
        value={glow.value ?? 70}
        min={0}
        max={200}
        unit="%"
        defaultValue={70}
        overridden={glow.overridden}
        onChange={(v) => onUpdate({ glow: v }, false)}
        onCommit={(v) => onUpdate({ glow: v }, true)}
        onResetOverride={() => onResetSideKey("glow")}
      />

      <Segmented<BlinkMode>
        value={modeVal}
        columns={3}
        options={[
          { value: "off", label: "Off" },
          { value: "wave", label: "Wave" },
          { value: "alternate", label: "Alt" },
          { value: "breathe", label: "Breathe" },
          { value: "random", label: "Twinkle" },
        ]}
        onChange={(v) => onUpdate({ blinkMode: v }, true)}
      />

      {modeVal !== "off" ? (
        <BlinkDetailControls
          effect={effect}
          side={side}
          modeVal={modeVal}
          hasFringe={hasFringe}
          onUpdate={onUpdate}
          onResetSideKey={onResetSideKey}
        />
      ) : null}
    </AccordionCard>
  );
}
