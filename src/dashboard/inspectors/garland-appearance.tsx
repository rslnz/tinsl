import { COLOR_PRESETS } from "../../shared/index.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { ColorEditor } from "../ui/color-editor.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { effectSlider, readEffectValue } from "./effect-value.js";
import { type GarlandBodyControlsProps, useGarlandBody } from "./garland-body-controls.js";
import { formatGlow } from "./param-limits.js";
import { mixedOrOverrideNote, sectionOverrideNote } from "./section-override-note.js";
import { TinselControls } from "./tinsel-controls.js";

const COLOR_KEYS = ["colors", "colorMode"] as const;

export function GarlandAppearance(props: GarlandBodyControlsProps) {
  const {
    effect,
    side,
    isTinsel,
    limits,
    onUpdate,
    onResetSideKey,
    point,
    strand,
    contourSectionCount,
  } = props;

  const colors = readEffectValue(effect, side, "colors");
  const colorMode = readEffectValue(effect, side, "colorMode");
  const singleBulb = Boolean(point && !strand && !isTinsel);

  const palette = singleBulb ? (
    <ColorEditor
      colors={[colors.value?.[0] ?? "#ffd28c"]}
      fixedCount
      onChangeColors={(next, record = true) =>
        onUpdate({ colors: [...next, ...(colors.value?.slice(1) ?? [])] }, record)
      }
    />
  ) : (
    <ColorEditor
      colors={colors.value ?? ["#ffd28c"]}
      presets={COLOR_PRESETS}
      labelNote={mixedOrOverrideNote(effect, contourSectionCount, COLOR_KEYS, { side })}
      colorMode={colorMode.value ?? "seq"}
      onChangeColors={(next, record = true) => onUpdate({ colors: next }, record)}
      onChangeMode={(mode) => onUpdate({ colorMode: mode }, true)}
    />
  );

  if (!isTinsel) return <LightsAppearance {...props} palette={palette} />;

  return (
    <AccordionCard title="Appearance">
      {palette}
      <TinselControls
        effect={effect}
        side={side}
        limits={limits}
        onUpdate={onUpdate}
        onResetSideKey={onResetSideKey}
      />
    </AccordionCard>
  );
}

function LightsAppearance({
  palette,
  ...props
}: GarlandBodyControlsProps & { palette: React.ReactNode }) {
  const { effect, contourSectionCount } = props;
  const { controls, dialog } = useGarlandBody(props);
  return (
    <>
      <AccordionCard title="Appearance">
        {controls}
        {palette}
        <ScrubBar
          label="Glow"
          labelNote={sectionOverrideNote(effect, contourSectionCount, ["glow"])}
          {...effectSlider(props, "glow", 60, formatGlow)}
          min={0}
          max={100}
          step={20}
          editable={false}
        />
      </AccordionCard>
      {dialog}
    </>
  );
}
