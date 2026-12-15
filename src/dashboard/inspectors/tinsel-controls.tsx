import { ScrubBar } from "../ui/scrub-bar.js";
import { effectSlider, type GarlandSubCardProps } from "./effect-value.js";
import styles from "./inspectors.module.css";
import { DEFAULT_LIMITS, formatFullness, formatSparkle } from "./param-limits.js";

export function TinselControls(props: GarlandSubCardProps) {
  const size = (props.limits ?? DEFAULT_LIMITS).tinselSize;

  return (
    <>
      <div className={styles.pairGrid}>
        <ScrubBar
          label="Thickness"
          {...effectSlider(props, "size", 28)}
          min={size.min}
          max={size.max}
          unit="px"
        />
        <ScrubBar
          label="Variation"
          {...effectSlider(props, "jitter", 20)}
          min={0}
          max={100}
          unit="%"
        />
      </div>

      <div className={styles.pairGrid}>
        <ScrubBar
          label="Fullness"
          {...effectSlider(props, "fullness", 100, formatFullness)}
          min={50}
          max={150}
          step={25}
          editable={false}
        />
        <ScrubBar
          label="Sparkle"
          {...effectSlider(props, "sparkle", 40, formatSparkle)}
          min={0}
          max={100}
          step={20}
          editable={false}
        />
      </div>
    </>
  );
}
