import type { AtmosphereWidget } from "../../shared/index.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { FieldRow } from "../ui/field-row.js";
import { ICON_SIZE, IconSpeed, IconSwirl, IconWave, IconWind } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { Switch } from "../ui/switch.js";
import styles from "./inspectors.module.css";

export interface AtmosphereMotionCardProps {
  widget: AtmosphereWidget;
  onUpdate: (patch: Partial<AtmosphereWidget>, record?: boolean) => void;
}

export function AtmosphereMotionCard({ widget, onUpdate }: AtmosphereMotionCardProps) {
  return (
    <AccordionCard title="Wind & Motion" icon={<IconWind size={ICON_SIZE.sm} />} defaultOpen>
      <div className={styles.sliderStack}>
        <ScrubBar
          label="Fall Speed"
          icon={<IconSpeed size={ICON_SIZE.sm} />}
          value={widget.speed}
          min={-250}
          max={400}
          step={1}
          defaultValue={55}
          onChange={(v) => onUpdate({ speed: v }, false)}
          onCommit={(v) => onUpdate({ speed: v }, true)}
        />
        <ScrubBar
          label="Wind"
          icon={<IconWind size={ICON_SIZE.sm} />}
          value={widget.wind}
          min={-450}
          max={450}
          step={1}
          defaultValue={0}
          onChange={(v) => onUpdate({ wind: v }, false)}
          onCommit={(v) => onUpdate({ wind: v }, true)}
        />
      </div>
      <div className={styles.sliderStack}>
        <div className={styles.pairGrid}>
          <ScrubBar
            label="Gusts"
            icon={<IconWind size={ICON_SIZE.sm} />}
            value={widget.gusts ?? 0}
            min={0}
            max={100}
            unit="%"
            defaultValue={0}
            onChange={(v) => onUpdate({ gusts: v }, false)}
            onCommit={(v) => onUpdate({ gusts: v }, true)}
          />
          <ScrubBar
            label="Swirl"
            icon={<IconSwirl size={ICON_SIZE.sm} />}
            value={widget.swirl ?? 0}
            min={0}
            max={100}
            unit="%"
            defaultValue={0}
            onChange={(v) => onUpdate({ swirl: v }, false)}
            onCommit={(v) => onUpdate({ swirl: v }, true)}
          />
        </div>
        <div className={styles.pairGrid}>
          <ScrubBar
            label="Sway"
            icon={<IconWave size={ICON_SIZE.sm} />}
            value={widget.sway ?? 50}
            min={0}
            max={100}
            unit="%"
            defaultValue={50}
            onChange={(v) => onUpdate({ sway: v }, false)}
            onCommit={(v) => onUpdate({ sway: v }, true)}
          />
          <ScrubBar
            label="Spin"
            icon={<IconSwirl size={ICON_SIZE.sm} />}
            value={widget.spin ?? 35}
            min={0}
            max={100}
            unit="%"
            defaultValue={35}
            onChange={(v) => onUpdate({ spin: v }, false)}
            onCommit={(v) => onUpdate({ spin: v }, true)}
          />
        </div>
      </div>
      <FieldRow label="Wind Streaks & Haze">
        <Switch
          label="Wind streaks"
          checked={Boolean(widget.windLines)}
          onChange={(windLines) => onUpdate({ windLines }, true)}
        />
      </FieldRow>
    </AccordionCard>
  );
}
