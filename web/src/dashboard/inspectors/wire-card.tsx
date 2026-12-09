import type { WireShape, WireStyle } from "@tinsl/shared";
import { AccordionCard } from "../ui/accordion-card.js";
import { FieldRow, fieldRowStyles } from "../ui/field-row.js";
import { ICON_SIZE, IconArcs, IconOpacity, IconWire } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { Segmented } from "../ui/segmented.js";
import { Switch } from "../ui/switch.js";
import { type GarlandSubCardProps, readEffectValue } from "./effect-value.js";
import styles from "./inspectors.module.css";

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
  const sag = readEffectValue(effect, side, "sag");
  const spansCount = readEffectValue(effect, side, "spansCount");
  const styleVal: WireStyle = wireStyle.value ?? "single";
  const defaultSag = isTinsel ? 0 : 18;
  const sagVal = sag.value ?? defaultSag;
  const activeWireColor = wireColor.value ?? "#314339";

  return (
    <AccordionCard
      title="Wire & Sag"
      icon={<IconWire size={ICON_SIZE.sm} />}
      defaultOpen
      actions={
        <Switch
          label="Toggle sag"
          checked={sagVal > 0}
          onChange={(on) => onUpdate({ sag: on ? 18 : 0 }, true)}
        />
      }
    >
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

      <div className={sagVal > 0 ? styles.pairGrid : undefined}>
        <ScrubBar
          label="Sag"
          icon={<IconWire size={ICON_SIZE.sm} />}
          value={sagVal}
          min={0}
          max={45}
          unit="%"
          defaultValue={defaultSag}
          overridden={sag.overridden}
          onChange={(v) => onUpdate({ sag: v }, false)}
          onCommit={(v) => onUpdate({ sag: v }, true)}
          onResetOverride={() => onResetSideKey("sag")}
        />
        {sagVal > 0 ? (
          <ScrubBar
            label="Arcs"
            icon={<IconArcs size={ICON_SIZE.sm} />}
            value={spansCount.value ?? 2}
            min={1}
            max={24}
            defaultValue={2}
            overridden={spansCount.overridden}
            onChange={(v) => onUpdate({ spansCount: v }, false)}
            onCommit={(v) => onUpdate({ spansCount: v }, true)}
            onResetOverride={() => onResetSideKey("spansCount")}
          />
        ) : null}
      </div>

      {!isTinsel && styleVal !== "none" ? (
        <>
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
        </>
      ) : null}
    </AccordionCard>
  );
}
