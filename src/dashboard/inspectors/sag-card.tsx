import { AccordionCard } from "../ui/accordion-card.js";
import { ICON_SIZE, IconArcs, IconWire } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { Switch } from "../ui/switch.js";
import { type GarlandSubCardProps, readEffectValue } from "./effect-value.js";
import styles from "./inspectors.module.css";

export function SagCard({
  effect,
  side,
  isTinsel = false,
  onUpdate,
  onResetSideKey,
}: GarlandSubCardProps) {
  const sag = readEffectValue(effect, side, "sag");
  const spansCount = readEffectValue(effect, side, "spansCount");
  const defaultSag = isTinsel ? 0 : 18;
  const sagVal = sag.value ?? defaultSag;

  return (
    <AccordionCard
      title="Sag"
      icon={<IconArcs size={ICON_SIZE.sm} />}
      enabled={sagVal > 0}
      actions={
        <Switch
          label="Toggle sag"
          checked={sagVal > 0}
          onChange={(on) => onUpdate({ sag: on ? 18 : 0 }, true)}
        />
      }
    >
      <div className={styles.pairGrid}>
        <ScrubBar
          label="Sag"
          icon={<IconWire size={ICON_SIZE.sm} />}
          value={sagVal}
          min={1}
          max={45}
          unit="%"
          defaultValue={18}
          overridden={sag.overridden}
          onChange={(v) => onUpdate({ sag: v }, false)}
          onCommit={(v) => onUpdate({ sag: v }, true)}
          onResetOverride={() => onResetSideKey("sag")}
        />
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
      </div>
    </AccordionCard>
  );
}
