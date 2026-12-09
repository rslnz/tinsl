import type { AtmosphereWidget } from "@tinsl/shared";
import { AccordionCard } from "../ui/accordion-card.js";
import { FieldRow } from "../ui/field-row.js";
import { ICON_SIZE, IconSpeed, IconSwirl, IconWind } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { Switch } from "../ui/switch.js";

export interface AtmosphereMotionCardProps {
  widget: AtmosphereWidget;
  onUpdate: (patch: Partial<AtmosphereWidget>, record?: boolean) => void;
}

export function AtmosphereMotionCard({ widget, onUpdate }: AtmosphereMotionCardProps) {
  return (
    <AccordionCard title="Wind & Motion" icon={<IconWind size={ICON_SIZE.sm} />} defaultOpen>
      <ScrubBar
        label="Speed"
        icon={<IconSpeed size={ICON_SIZE.sm} />}
        value={widget.speed}
        min={-400}
        max={600}
        step={5}
        defaultValue={55}
        onChange={(v) => onUpdate({ speed: v }, false)}
        onCommit={(v) => onUpdate({ speed: v }, true)}
      />
      <ScrubBar
        label="Wind"
        icon={<IconWind size={ICON_SIZE.sm} />}
        value={widget.wind}
        min={-600}
        max={600}
        step={5}
        defaultValue={0}
        onChange={(v) => onUpdate({ wind: v }, false)}
        onCommit={(v) => onUpdate({ wind: v }, true)}
      />
      <ScrubBar
        label="Gusts"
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
      <ScrubBar
        label="Sway"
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
        value={widget.spin ?? 35}
        min={0}
        max={100}
        unit="%"
        defaultValue={35}
        onChange={(v) => onUpdate({ spin: v }, false)}
        onCommit={(v) => onUpdate({ spin: v }, true)}
      />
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
