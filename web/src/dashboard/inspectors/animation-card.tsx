import type { BlinkMode } from "@tinsl/shared";
import { AccordionCard } from "../ui/accordion-card.js";
import { ICON_SIZE, IconSparkles, IconWave } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { Segmented } from "../ui/segmented.js";
import { BlinkDetailControls } from "./blink-detail-controls.js";
import { type GarlandSubCardProps, readEffectValue } from "./effect-value.js";

const BLINK_MODES = [
  { value: "off", label: "Off" },
  { value: "wave", label: "Wave" },
  { value: "alternate", label: "Alt" },
  { value: "breathe", label: "Breathe" },
  { value: "random", label: "Twinkle" },
] as const;

export function AnimationCard({ effect, side, onUpdate, onResetSideKey }: GarlandSubCardProps) {
  const glow = readEffectValue(effect, side, "glow");
  const blinkMode = readEffectValue(effect, side, "blinkMode");
  const fringePct = readEffectValue(effect, side, "fringePct");
  const modeVal: BlinkMode = blinkMode.value ?? "wave";
  const hasFringe = (fringePct.value ?? 0) > 0;

  return (
    <AccordionCard title="Glow & Animation" icon={<IconWave size={ICON_SIZE.sm} />} defaultOpen>
      <ScrubBar
        label="Glow"
        icon={<IconSparkles size={ICON_SIZE.sm} />}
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
        options={BLINK_MODES}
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
