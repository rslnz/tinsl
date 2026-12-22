import { AccordionCard } from "../ui/accordion-card.js";
import { FieldRow, fieldRowStyles } from "../ui/field-row.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { SharedButton } from "../ui/shared-button.js";
import { effectSlider, type GarlandSubCardProps, readEffectValue } from "./effect-value.js";
import { AdvancedCard } from "./garland-inspector.js";
import { DEFAULT_LIMITS, formatSparkle } from "./param-limits.js";

function IcicleControls(props: GarlandSubCardProps & { point?: boolean }) {
  const count = (props.limits ?? DEFAULT_LIMITS).icicleCount;

  return (
    <>
      {!props.point && (
        <ScrubBar
          label="Count"
          {...effectSlider(props, "itemCount", 24)}
          min={count.min}
          max={count.max}
        />
      )}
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
  const sizeLimit = isCap ? limits.capDepth : limits.icicleLength;
  const colors = readEffectValue(effect, side, "colors");
  const mixedColor = effect.mixed?.includes("colors");
  const baseColor = colors.value?.[0] ?? spec.defColor;

  return (
    <>
      <AccordionCard title="Geometry">
        <ScrubBar
          label={spec.sizeLabel}
          {...effectSlider(props, "size", spec.defSize)}
          min={sizeLimit.min}
          max={sizeLimit.max}
          unit="px"
        />

        {isCap ? (
          <ScrubBar
            label="Overhang"
            {...effectSlider(props, "overhang", 35)}
            min={0}
            max={80}
            unit="%"
          />
        ) : (
          <IcicleControls
            point={props.point}
            effect={effect}
            side={side}
            limits={limits}
            onUpdate={onUpdate}
            onResetSideKey={onResetSideKey}
          />
        )}

        <ScrubBar
          label="Variation"
          {...effectSlider(props, "jitter", spec.defJitter)}
          min={0}
          max={100}
          unit="%"
        />
      </AccordionCard>

      <AccordionCard title="Appearance">
        <FieldRow
          label="Tint color"
          labelNote={
            <>
              {mixedColor && <small>Mixed</small>}
              {(colors.overridden || mixedColor) && (
                <SharedButton label="tint color" onClick={() => onResetSideKey("colors")} />
              )}
            </>
          }
        >
          <input
            type="color"
            className={fieldRowStyles.colorInput}
            aria-label="Tint color"
            value={baseColor}
            onChange={(e) => onUpdate({ colors: [e.target.value] }, true)}
          />
        </FieldRow>
      </AccordionCard>

      {side === null && (
        <AdvancedCard
          effect={effect}
          side={side}
          onUpdate={onUpdate}
          onResetSideKey={onResetSideKey}
        />
      )}
    </>
  );
}
