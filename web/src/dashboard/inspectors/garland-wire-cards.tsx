import type {
  DecorEffect,
  EffectParams,
  FringeAlign,
  FringeMix,
  WireShape,
  WireStyle,
} from "@tinsl/shared";
import { AccordionCard, Segmented } from "../ui/controls.js";
import { IconCurtain, IconWire } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import styles from "./inspectors.module.css";

export function readEffectValue<K extends keyof EffectParams>(
  effect: DecorEffect,
  side: number | null,
  key: K,
): { value: EffectParams[K]; overridden: boolean } {
  if (side !== null) {
    const ov = effect.sideOverrides?.[String(side)];
    if (ov && key in ov) return { value: ov[key], overridden: true };
  }
  return { value: effect[key], overridden: false };
}

export interface GarlandSubCardProps {
  effect: DecorEffect;
  side: number | null;
  isTinsel?: boolean;
  onUpdate: (patch: Partial<EffectParams>, record?: boolean) => void;
  onResetSideKey: (key: keyof EffectParams) => void;
}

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
    <AccordionCard title="Wire & Sag" icon={<IconWire size={14} />} defaultOpen>
      <Segmented<WireStyle>
        value={styleVal}
        options={
          isTinsel
            ? [
                { value: "single", label: "Single" },
                { value: "double", label: "Double" },
                { value: "braid", label: "Braid" },
              ]
            : [
                { value: "single", label: "Single" },
                { value: "double", label: "Double" },
                { value: "braid", label: "Braid" },
                { value: "none", label: "None" },
              ]
        }
        onChange={(v) => onUpdate({ wireStyle: v }, true)}
      />

      <Segmented<WireShape>
        value={wireShape.value ?? "straight"}
        options={[
          { value: "straight", label: "Straight" },
          { value: "wave", label: "Wave" },
          { value: "zigzag", label: "Zigzag" },
        ]}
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
          <div className={styles.row}>
            <span className={styles.rowLabel}>Wire Color</span>
            <input
              type="color"
              className={styles.colorInput}
              aria-label="Wire color"
              value={wireColor.value ?? "#314339"}
              onChange={(e) => onUpdate({ wireColor: e.target.value }, true)}
            />
          </div>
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

export function CurtainCard({ effect, side, onUpdate, onResetSideKey }: GarlandSubCardProps) {
  const fringePct = readEffectValue(effect, side, "fringePct");
  const fringeBulbs = readEffectValue(effect, side, "fringeBulbs");
  const fringeMix = readEffectValue(effect, side, "fringeMix");
  const fringeAlign = readEffectValue(effect, side, "fringeAlign");
  const pctVal = fringePct.value ?? 0;
  const active = pctVal > 0;

  return (
    <AccordionCard title="Curtain" icon={<IconCurtain size={14} />} defaultOpen={active}>
      <ScrubBar
        label="Drop Length"
        value={pctVal}
        min={0}
        max={100}
        unit="%"
        defaultValue={0}
        overridden={fringePct.overridden}
        onChange={(v) => onUpdate({ fringePct: v }, false)}
        onCommit={(v) => onUpdate({ fringePct: v }, true)}
        onResetOverride={() => onResetSideKey("fringePct")}
      />

      {active ? (
        <>
          <ScrubBar
            label="Bulbs / Strand"
            value={fringeBulbs.value ?? 4}
            min={1}
            max={20}
            defaultValue={4}
            overridden={fringeBulbs.overridden}
            onChange={(v) => onUpdate({ fringeBulbs: v }, false)}
            onCommit={(v) => onUpdate({ fringeBulbs: v }, true)}
            onResetOverride={() => onResetSideKey("fringeBulbs")}
          />
          <Segmented<FringeMix>
            value={fringeMix.value ?? "strand"}
            options={[
              { value: "strand", label: "Per Strand" },
              { value: "bulb", label: "Per Bulb" },
            ]}
            onChange={(v) => onUpdate({ fringeMix: v }, true)}
          />
          <Segmented<FringeAlign>
            value={fringeAlign.value ?? "sag"}
            options={[
              { value: "sag", label: "Follow Sag" },
              { value: "flat", label: "Flat Bottom" },
            ]}
            onChange={(v) => onUpdate({ fringeAlign: v }, true)}
          />
        </>
      ) : null}
    </AccordionCard>
  );
}
