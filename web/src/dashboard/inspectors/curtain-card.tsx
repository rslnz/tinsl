import type { FringeAlign, FringeMix } from "@tinsl/shared";
import { AccordionCard } from "../ui/accordion-card.js";
import { ICON_SIZE, IconCurtain } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { Segmented } from "../ui/segmented.js";
import { type GarlandSubCardProps, readEffectValue } from "./effect-value.js";

const MIX_OPTIONS = [
  { value: "strand", label: "Per Strand" },
  { value: "bulb", label: "Per Bulb" },
] as const;

const ALIGN_OPTIONS = [
  { value: "sag", label: "Follow Sag" },
  { value: "flat", label: "Flat Bottom" },
] as const;

export function CurtainCard({ effect, side, onUpdate, onResetSideKey }: GarlandSubCardProps) {
  const fringePct = readEffectValue(effect, side, "fringePct");
  const fringeBulbs = readEffectValue(effect, side, "fringeBulbs");
  const fringeMix = readEffectValue(effect, side, "fringeMix");
  const fringeAlign = readEffectValue(effect, side, "fringeAlign");
  const pctVal = fringePct.value ?? 0;

  return (
    <AccordionCard
      title="Curtain"
      icon={<IconCurtain size={ICON_SIZE.sm} />}
      defaultOpen={pctVal > 0}
    >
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

      {pctVal > 0 ? (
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
            options={MIX_OPTIONS}
            onChange={(v) => onUpdate({ fringeMix: v }, true)}
          />
          <Segmented<FringeAlign>
            value={fringeAlign.value ?? "sag"}
            options={ALIGN_OPTIONS}
            onChange={(v) => onUpdate({ fringeAlign: v }, true)}
          />
        </>
      ) : null}
    </AccordionCard>
  );
}
