import { useRef } from "react";
import type { BlinkMode } from "../../shared/index.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { FieldRow } from "../ui/field-row.js";
import {
  ICON_SIZE,
  IconAlternate,
  IconBreathe,
  IconContrast,
  IconDuty,
  IconSparkles,
  IconSpeed,
  IconWave,
} from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { Segmented } from "../ui/segmented.js";
import { Switch } from "../ui/switch.js";
import { BlinkDetailControls } from "./blink-detail-controls.js";
import { type GarlandSubCardProps, readEffectValue } from "./effect-value.js";
import styles from "./inspectors.module.css";

const ACTIVE_BLINK_MODES = [
  { value: "wave", label: "Wave", icon: <IconWave size={ICON_SIZE.sm} /> },
  { value: "alternate", label: "Alternate", icon: <IconAlternate size={ICON_SIZE.sm} /> },
  { value: "breathe", label: "Breathe", icon: <IconBreathe size={ICON_SIZE.sm} /> },
  { value: "random", label: "Twinkle", icon: <IconSparkles size={ICON_SIZE.sm} /> },
] as const;

export function AnimationCard({ effect, side, onUpdate, onResetSideKey }: GarlandSubCardProps) {
  const blinkMode = readEffectValue(effect, side, "blinkMode");
  const fringePct = readEffectValue(effect, side, "fringePct");
  const cycles = readEffectValue(effect, side, "cycles");
  const depth = readEffectValue(effect, side, "depth");
  const blinkSmooth = readEffectValue(effect, side, "blinkSmooth");
  const blinkDuty = readEffectValue(effect, side, "blinkDuty");

  const modeVal: BlinkMode = blinkMode.value ?? "wave";
  const enabled = modeVal !== "off";
  const hasFringe = (fringePct.value ?? 0) > 0;
  const lastActiveRef = useRef<BlinkMode>("wave");

  if (enabled) {
    lastActiveRef.current = modeVal;
  }

  return (
    <AccordionCard
      title="Motion"
      icon={<IconWave size={ICON_SIZE.sm} />}
      enabled={enabled}
      actions={
        <Switch
          label="Toggle motion"
          checked={enabled}
          onChange={(on) => onUpdate({ blinkMode: on ? lastActiveRef.current : "off" }, true)}
        />
      }
    >
      <div className={styles.sliderStack}>
        <div className={styles.pairGrid}>
          <ScrubBar
            label="Speed"
            icon={<IconSpeed size={ICON_SIZE.sm} />}
            value={cycles.value ?? 22}
            min={4}
            max={60}
            unit="/min"
            defaultValue={22}
            overridden={cycles.overridden}
            onChange={(v) => onUpdate({ cycles: v }, false)}
            onCommit={(v) => onUpdate({ cycles: v }, true)}
            onResetOverride={() => onResetSideKey("cycles")}
          />
          <ScrubBar
            label="Contrast"
            icon={<IconContrast size={ICON_SIZE.sm} />}
            value={depth.value ?? 56}
            min={10}
            max={100}
            unit="%"
            defaultValue={56}
            overridden={depth.overridden}
            onChange={(v) => onUpdate({ depth: v }, false)}
            onCommit={(v) => onUpdate({ depth: v }, true)}
            onResetOverride={() => onResetSideKey("depth")}
          />
        </div>

        <div className={styles.pairGrid}>
          <ScrubBar
            label="Smooth"
            icon={<IconWave size={ICON_SIZE.sm} />}
            value={blinkSmooth.value ?? 75}
            min={0}
            max={100}
            unit="%"
            defaultValue={75}
            overridden={blinkSmooth.overridden}
            onChange={(v) => onUpdate({ blinkSmooth: v }, false)}
            onCommit={(v) => onUpdate({ blinkSmooth: v }, true)}
            onResetOverride={() => onResetSideKey("blinkSmooth")}
          />
          <ScrubBar
            label="Duty"
            icon={<IconDuty size={ICON_SIZE.sm} />}
            value={blinkDuty.value ?? 50}
            min={10}
            max={90}
            unit="%"
            defaultValue={50}
            overridden={blinkDuty.overridden}
            onChange={(v) => onUpdate({ blinkDuty: v }, false)}
            onCommit={(v) => onUpdate({ blinkDuty: v }, true)}
            onResetOverride={() => onResetSideKey("blinkDuty")}
          />
        </div>
      </div>

      <div className={styles.fieldGroup}>
        <FieldRow label="Mode" />
        <Segmented<BlinkMode>
          value={modeVal}
          columns={2}
          options={ACTIVE_BLINK_MODES}
          onChange={(v) => onUpdate({ blinkMode: v }, true)}
        />
      </div>

      <BlinkDetailControls
        effect={effect}
        side={side}
        modeVal={modeVal}
        hasFringe={hasFringe}
        onUpdate={onUpdate}
        onResetSideKey={onResetSideKey}
      />
    </AccordionCard>
  );
}
