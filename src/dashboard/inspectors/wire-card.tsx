import type { WireShape, WireStyle } from "../../shared/index.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { ChoiceSelect } from "../ui/choice-select.js";
import colorStyles from "../ui/color-editor.module.css";
import { ColorPicker } from "../ui/color-picker.js";
import { FieldRow } from "../ui/field-row.js";
import {
  ICON_SIZE,
  IconNone,
  IconSteady,
  IconWave,
  IconWireBraid,
  IconWireDouble,
  IconZigzag,
} from "../ui/icons.js";
import { Popover } from "../ui/popover.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { SharedButton } from "../ui/shared-button.js";
import { effectSlider, type GarlandSubCardProps, readEffectValue } from "./effect-value.js";
import styles from "./inspectors.module.css";

const TINSEL_STYLES = [
  { value: "single", label: "Single", icon: <IconSteady size={ICON_SIZE.sm} /> },
  { value: "double", label: "Double", icon: <IconWireDouble size={ICON_SIZE.sm} /> },
  { value: "braid", label: "Braid", icon: <IconWireBraid size={ICON_SIZE.sm} /> },
] as const;

const BULB_STYLES = [
  ...TINSEL_STYLES,
  { value: "none", label: "None", icon: <IconNone size={ICON_SIZE.sm} /> },
] as const;

const WIRE_SHAPES = [
  { value: "straight", label: "Straight", icon: <IconSteady size={ICON_SIZE.sm} /> },
  { value: "wave", label: "Wave", icon: <IconWave size={ICON_SIZE.sm} /> },
  { value: "zigzag", label: "Zigzag", icon: <IconZigzag size={ICON_SIZE.sm} /> },
] as const;

const WIRE_COLOR_PRESETS = [
  ["Charcoal", "#1c2028"],
  ["Dark green", "#314339"],
  ["Slate blue", "#617995"],
  ["Warm gray", "#8e877e"],
  ["Copper", "#a96d59"],
  ["Muted gold", "#c9a252"],
  ["Ivory", "#e4cca6"],
  ["Silver", "#dce3ee"],
] as const;

export function WireCard(props: GarlandSubCardProps) {
  const { effect, side, isTinsel = false, onUpdate } = props;

  const wireStyle = readEffectValue(effect, side, "wireStyle");
  const wireShape = readEffectValue(effect, side, "wireShape");
  const wireColor = readEffectValue(effect, side, "wireColor");

  const legacyWave = wireStyle.value === "wave";
  const styleVal: WireStyle = legacyWave ? "single" : (wireStyle.value ?? "single");
  const shapeVal: WireShape = wireShape.value ?? (legacyWave ? "wave" : "straight");

  const activeWireColor = wireColor.value ?? "#314339";

  const styleLabel = BULB_STYLES.find((s) => s.value === styleVal)?.label;

  return (
    <AccordionCard
      title="Wire"
      defaultOpen={false}
      summary={effect.mixed?.includes("wireStyle") ? "Mixed" : styleLabel}
    >
      <div className={styles.sliderStack}>
        <ChoiceSelect<WireStyle>
          label="Style"
          labelNote={
            wireStyle.overridden && (
              <SharedButton label="wire style" onClick={() => props.onResetSideKey("wireStyle")} />
            )
          }
          mixed={effect.mixed?.includes("wireStyle")}
          value={styleVal}
          options={isTinsel ? TINSEL_STYLES : BULB_STYLES}
          onChange={(v) =>
            onUpdate({ wireStyle: v, ...(legacyWave && { wireShape: shapeVal }) }, true)
          }
        />
        <ChoiceSelect<WireShape>
          label="Path Shape"
          labelNote={
            wireShape.overridden && (
              <SharedButton label="path shape" onClick={() => props.onResetSideKey("wireShape")} />
            )
          }
          mixed={effect.mixed?.includes("wireShape")}
          value={shapeVal}
          options={WIRE_SHAPES}
          onChange={(v) => onUpdate({ wireShape: v }, true)}
        />

        {!isTinsel && styleVal !== "none" ? (
          <div className={styles.sliderStack}>
            <FieldRow
              label={effect.mixed?.includes("wireColor") ? "Wire Color · Mixed" : "Wire Color"}
              labelNote={
                wireColor.overridden && (
                  <SharedButton
                    label="wire color"
                    onClick={() => props.onResetSideKey("wireColor")}
                  />
                )
              }
            >
              <Popover
                triggerIcon
                triggerClassName={colorStyles.swatch}
                triggerTitle={activeWireColor}
                triggerLabel={`Wire color: ${activeWireColor}`}
                trigger={
                  <span className={colorStyles.tileColor} style={{ background: activeWireColor }} />
                }
              >
                {(close) => (
                  <ColorPicker
                    current={activeWireColor}
                    shades={WIRE_COLOR_PRESETS}
                    onPick={(wireColor, record = true) => onUpdate({ wireColor }, record)}
                    onPresetPicked={close}
                  />
                )}
              </Popover>
            </FieldRow>

            <ScrubBar
              label="Wire Opacity"
              {...effectSlider(props, "wireOpacity", 100)}
              min={10}
              max={100}
              step={5}
              unit="%"
            />
          </div>
        ) : null}
      </div>
    </AccordionCard>
  );
}
