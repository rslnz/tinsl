import { ScrubBar } from "../ui/scrub-bar.js";
import { effectSlider, type GarlandSubCardProps } from "./effect-value.js";
import { DEFAULT_LIMITS, formatSparkle } from "./param-limits.js";

export function IcicleControls(props: GarlandSubCardProps) {
  const count = (props.limits ?? DEFAULT_LIMITS).icicleCount;

  return (
    <>
      <ScrubBar
        label="Count"
        {...effectSlider(props, "itemCount", 24)}
        min={count.min}
        max={count.max}
      />
      <ScrubBar
        label="Thickness"
        {...effectSlider(props, "fullness", 100)}
        min={50}
        max={160}
        unit="%"
      />
      <ScrubBar
        label="Sparkle"
        {...effectSlider(props, "sparkle", 40, formatSparkle)}
        min={0}
        max={100}
        step={20}
        editable={false}
      />
    </>
  );
}
