import { AccordionCard } from "../ui/accordion-card.js";
import { ColorField } from "../ui/color-field.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { SeedCard } from "../ui/seed-control.js";
import { effectSlider, type GarlandSubCardProps, readEffectValue } from "./effect-value.js";
import styles from "./inspectors.module.css";
import { DEFAULT_LIMITS, formatSparkle } from "./param-limits.js";

function IcicleGeometry(props: GarlandSubCardProps & { point?: boolean }) {
  const limits = props.limits ?? DEFAULT_LIMITS;
  const sparkle = (
    <ScrubBar
      label="Sparkle"
      {...effectSlider(props, "sparkle", 40, formatSparkle)}
      min={0}
      max={100}
      step={20}
      editable={false}
    />
  );
  const variation = (
    <ScrubBar
      label="Variation"
      {...effectSlider(props, "jitter", WINTER_SPEC.icicles.defJitter)}
      min={0}
      max={100}
      unit="%"
    />
  );

  return (
    <>
      <div className={styles.pairGrid}>
        <ScrubBar
          label={WINTER_SPEC.icicles.sizeLabel}
          {...effectSlider(props, "size", WINTER_SPEC.icicles.defSize)}
          min={limits.icicleLength.min}
          max={limits.icicleLength.max}
          unit="px"
        />
        <ScrubBar
          label="Thickness"
          {...effectSlider(props, "fullness", 100)}
          min={50}
          max={160}
          unit="%"
        />
      </div>

      {props.point ? (
        <div className={styles.pairGrid}>
          {variation}
          {sparkle}
        </div>
      ) : (
        <>
          <div className={styles.pairGrid}>
            <ScrubBar
              label="Count"
              {...effectSlider(props, "itemCount", 24)}
              min={limits.icicleCount.min}
              max={limits.icicleCount.max}
            />
            {variation}
          </div>
          {sparkle}
        </>
      )}
    </>
  );
}

const WINTER_SPEC = {
  cap: {
    sizeLabel: "Depth",
    defSize: 24,
    defJitter: 40,
    defColor: "#f1f8ff",
  },
  icicles: {
    sizeLabel: "Length",
    defSize: 60,
    defJitter: 55,
    defColor: "#c8ecff",
  },
} as const;

type WinterControlsProps = GarlandSubCardProps & { point?: boolean };

export function WinterControls(props: WinterControlsProps) {
  const { effect, side, limits = DEFAULT_LIMITS, onUpdate, onResetSideKey } = props;

  const isCap = effect.type === "cap";
  const spec = isCap ? WINTER_SPEC.cap : WINTER_SPEC.icicles;
  const colors = readEffectValue(effect, side, "colors");
  const mixedColor = effect.mixed?.includes("colors");
  const baseColor = colors.value?.[0] ?? spec.defColor;

  return (
    <>
      <AccordionCard title="Geometry">
        {isCap ? (
          <>
            <ScrubBar
              label={spec.sizeLabel}
              {...effectSlider(props, "size", spec.defSize)}
              min={limits.capDepth.min}
              max={limits.capDepth.max}
              unit="px"
            />
            <ScrubBar
              label="Overhang"
              {...effectSlider(props, "overhang", 35)}
              min={0}
              max={80}
              unit="%"
            />
            <ScrubBar
              label="Variation"
              {...effectSlider(props, "jitter", spec.defJitter)}
              min={0}
              max={100}
              unit="%"
            />
          </>
        ) : (
          <IcicleGeometry {...props} limits={limits} />
        )}
      </AccordionCard>

      <AccordionCard title="Appearance">
        <ColorField
          label="Tint color"
          color={baseColor}
          mixed={mixedColor}
          onReset={colors.overridden || mixedColor ? () => onResetSideKey("colors") : undefined}
          onPick={(color, record = true) => onUpdate({ colors: [color] }, record)}
        />
      </AccordionCard>

      {side === null && (
        <SeedCard seed={effect.seed} onCommit={(seed) => onUpdate({ seed }, true)} />
      )}
    </>
  );
}
