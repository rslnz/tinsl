import type { WireShape, WireStyle } from "@tinsl/shared";
import { AccordionCard } from "../ui/accordion-card.js";
import { FieldRow, fieldRowStyles } from "../ui/field-row.js";
import { ICON_SIZE, IconWire } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { Segmented } from "../ui/segmented.js";
import { type GarlandSubCardProps, readEffectValue } from "./effect-value.js";

const TINSEL_STYLES = [
  { value: "single", label: "Single" },
  { value: "double", label: "Double" },
  { value: "braid", label: "Braid" },
] as const;

const BULB_STYLES = [...TINSEL_STYLES, { value: "none", label: "None" }] as const;

const WIRE_SHAPES = [
  { value: "straight", label: "Straight" },
  { value: "wave", label: "Wave" },
  { value: "zigzag", label: "Zigzag" },
] as const;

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
  const sag = readEffectValue(effect, side, "sag");
  const spansCount = readEffectValue(effect, side, "spansCount");
  const styleVal: WireStyle = wireStyle.value ?? "single";
  const defaultSag = isTinsel ? 0 : 18;

  return (
    <AccordionCard title="Wire & Sag" icon={<IconWire size={ICON_SIZE.sm} />} defaultOpen>
      <Segmented<WireStyle>
        value={styleVal}
        options={isTinsel ? TINSEL_STYLES : BULB_STYLES}
        onChange={(v) => onUpdate({ wireStyle: v }, true)}
      />

      <Segmented<WireShape>
        value={wireShape.value ?? "straight"}
        options={WIRE_SHAPES}
        onChange={(v) => onUpdate({ wireShape: v }, true)}
      />

      <ScrubBar
        label="Sag"
        value={sag.value ?? defaultSag}
        min={0}
        max={100}
        unit="%"
        defaultValue={defaultSag}
        overridden={sag.overridden}
        onChange={(v) => onUpdate({ sag: v }, false)}
        onCommit={(v) => onUpdate({ sag: v }, true)}
        onResetOverride={() => onResetSideKey("sag")}
      />

      <ScrubBar
        label="Spans"
        value={spansCount.value ?? 2}
        min={1}
        max={24}
        defaultValue={2}
        overridden={spansCount.overridden}
        onChange={(v) => onUpdate({ spansCount: v }, false)}
        onCommit={(v) => onUpdate({ spansCount: v }, true)}
        onResetOverride={() => onResetSideKey("spansCount")}
      />

      {!isTinsel && styleVal !== "none" ? (
        <>
          <FieldRow label="Wire Color">
            <input
              type="color"
              className={fieldRowStyles.colorInput}
              aria-label="Wire color"
              value={wireColor.value ?? "#314339"}
              onChange={(e) => onUpdate({ wireColor: e.target.value }, true)}
            />
          </FieldRow>
          <ScrubBar
            label="Wire Opacity"
            value={wireOpacity.value ?? 100}
            min={0}
            max={100}
            unit="%"
            defaultValue={100}
            overridden={wireOpacity.overridden}
            onChange={(v) => onUpdate({ wireOpacity: v }, false)}
            onCommit={(v) => onUpdate({ wireOpacity: v }, true)}
            onResetOverride={() => onResetSideKey("wireOpacity")}
          />
        </>
      ) : null}
    </AccordionCard>
  );
}
