import type { WireShape, WireStyle } from "../../shared/index.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { FieldRow, fieldRowStyles } from "../ui/field-row.js";
import {
  ICON_SIZE,
  IconNone,
  IconOpacity,
  IconSteady,
  IconWave,
  IconWire,
  IconWireBraid,
  IconWireDouble,
  IconZigzag,
} from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { Segmented } from "../ui/segmented.js";
import { type GarlandSubCardProps, readEffectValue } from "./effect-value.js";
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

const WIRE_COLOR_PRESETS = ["#314339", "#1c2028", "#dce3ee", "#c9a252"] as const;

export function WireCard({
  effect,
  side,
  isTinsel = false,
  onUpdate,
  onResetSideKey,
}: GarlandSubCardProps) {
  const wireStyle = readEffectValue(effect, side, "wireStyle");
  const wireShape = readEffectValue(effect, side, "wireShape");
  const wireColor = readEffectValue(effect, side, "wireColor");
  const wireOpacity = readEffectValue(effect, side, "wireOpacity");
  const styleVal: WireStyle = wireStyle.value ?? "single";
  const activeWireColor = wireColor.value ?? "#314339";

  return (
    <AccordionCard title="Wire" icon={<IconWire size={ICON_SIZE.sm} />} defaultOpen>
      <div className={styles.fieldGroup}>
        <FieldRow label="Style" />
        <Segmented<WireStyle>
          value={styleVal}
          options={isTinsel ? TINSEL_STYLES : BULB_STYLES}
          onChange={(v) => onUpdate({ wireStyle: v }, true)}
        />
        {!isTinsel && styleVal !== "none" ? (
          <div className={styles.sliderStack}>
            <FieldRow label="Wire Color">
              <div className={styles.headerActions}>
                {WIRE_COLOR_PRESETS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    title={hex}
                    aria-label={`Wire color ${hex}`}
                    aria-pressed={activeWireColor.toLowerCase() === hex}
                    onClick={() => onUpdate({ wireColor: hex }, true)}
                    className={`${styles.wireSwatch} ${activeWireColor.toLowerCase() === hex ? styles.wireSwatchActive : ""}`}
                    style={{ background: hex }}
                  />
                ))}
                <input
                  type="color"
                  className={fieldRowStyles.colorInput}
                  aria-label="Custom wire color"
                  value={activeWireColor}
                  onChange={(e) => onUpdate({ wireColor: e.target.value }, true)}
                />
              </div>
            </FieldRow>
            <ScrubBar
              label="Wire Opacity"
              icon={<IconOpacity size={ICON_SIZE.sm} />}
              value={wireOpacity.value ?? 100}
              min={10}
              max={100}
              step={5}
              unit="%"
              defaultValue={100}
              overridden={wireOpacity.overridden}
              onChange={(v) => onUpdate({ wireOpacity: v }, false)}
              onCommit={(v) => onUpdate({ wireOpacity: v }, true)}
              onResetOverride={() => onResetSideKey("wireOpacity")}
            />
          </div>
        ) : null}
      </div>

      <div className={styles.fieldGroup}>
        <FieldRow label="Path Shape" />
        <Segmented<WireShape>
          value={wireShape.value ?? "straight"}
          options={WIRE_SHAPES}
          onChange={(v) => onUpdate({ wireShape: v }, true)}
        />
      </div>
    </AccordionCard>
  );
}
