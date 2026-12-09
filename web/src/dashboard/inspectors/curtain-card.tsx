import type { FringeAlign, FringeMix } from "@tinsl/shared";
import { Card } from "../ui/card.js";
import { ICON_SIZE, IconCount, IconCurtain } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { Segmented } from "../ui/segmented.js";
import { Switch } from "../ui/switch.js";
import { type GarlandSubCardProps, readEffectValue } from "./effect-value.js";
import styles from "./inspectors.module.css";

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
  const sag = readEffectValue(effect, side, "sag");
  const pctVal = fringePct.value ?? 0;
  const bulbsVal = fringeBulbs.value ?? 4;
  const sagVal = sag.value ?? 18;

  return (
    <Card
      title="Curtain"
      icon={<IconCurtain size={ICON_SIZE.sm} />}
      actions={
        <Switch
          label="Toggle curtain"
          checked={pctVal > 0}
          onChange={(on) => onUpdate({ fringePct: on ? 25 : 0 }, true)}
        />
      }
    >
      {pctVal > 0 ? (
        <>
          <div className={styles.pairGrid}>
            <ScrubBar
              label="Length"
              icon={<IconCurtain size={ICON_SIZE.sm} />}
              value={pctVal}
              min={0}
              max={100}
              unit="%"
              defaultValue={25}
              overridden={fringePct.overridden}
              onChange={(v) => onUpdate({ fringePct: v }, false)}
              onCommit={(v) => onUpdate({ fringePct: v }, true)}
              onResetOverride={() => onResetSideKey("fringePct")}
            />
            <ScrubBar
              label="Bulbs"
              icon={<IconCount size={ICON_SIZE.sm} />}
              value={bulbsVal}
              min={1}
              max={50}
              defaultValue={4}
              overridden={fringeBulbs.overridden}
              onChange={(v) => onUpdate({ fringeBulbs: v }, false)}
              onCommit={(v) => onUpdate({ fringeBulbs: v }, true)}
              onResetOverride={() => onResetSideKey("fringeBulbs")}
            />
          </div>
          {bulbsVal > 1 ? (
            <Segmented<FringeMix>
              value={fringeMix.value ?? "strand"}
              options={MIX_OPTIONS}
              onChange={(v) => onUpdate({ fringeMix: v }, true)}
            />
          ) : null}
          {sagVal > 0 ? (
            <Segmented<FringeAlign>
              value={fringeAlign.value ?? "sag"}
              options={ALIGN_OPTIONS}
              onChange={(v) => onUpdate({ fringeAlign: v }, true)}
            />
          ) : null}
        </>
      ) : null}
    </Card>
  );
}
