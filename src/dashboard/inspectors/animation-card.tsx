import { useRef } from "react";
import { type BlinkMode, resolveLightMounting, sectionLightMounting } from "../../shared/index.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { ChoiceSelect } from "../ui/choice-select.js";
import { ICON_SIZE, IconAlternate, IconBreathe, IconSparkles, IconWave } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { SharedButton } from "../ui/shared-button.js";
import { Switch } from "../ui/switch.js";
import { BlinkDetailControls } from "./blink-detail-controls.js";
import { effectSlider, type GarlandSubCardProps, readEffectValue } from "./effect-value.js";
import styles from "./inspectors.module.css";

const ACTIVE_BLINK_MODES = [
  { value: "wave", label: "Wave", icon: <IconWave size={ICON_SIZE.sm} /> },
  { value: "alternate", label: "Alternate", icon: <IconAlternate size={ICON_SIZE.sm} /> },
  { value: "breathe", label: "Breathe", icon: <IconBreathe size={ICON_SIZE.sm} /> },
  { value: "random", label: "Twinkle", icon: <IconSparkles size={ICON_SIZE.sm} /> },
] as const;

export function AnimationCard(props: GarlandSubCardProps) {
  const { effect, side, onUpdate, onResetSideKey } = props;

  const blinkMode = readEffectValue(effect, side, "blinkMode");
  const baseMounting = resolveLightMounting(
    effect,
    effect.type === "fringe" || effect.kind === "fringe",
  );
  const section = side === null ? undefined : effect.sideOverrides?.[side];

  const modeVal: BlinkMode = blinkMode.value ?? "wave";
  const enabled = modeVal !== "off";

  const hasFringe =
    (section ? sectionLightMounting(baseMounting, section) : baseMounting) !== "wire";

  const lastActiveRef = useRef<BlinkMode>("wave");

  if (enabled) {
    lastActiveRef.current = modeVal;
  }

  const modeLabel = ACTIVE_BLINK_MODES.find((m) => m.value === modeVal)?.label;

  return (
    <AccordionCard
      title="Motion"
      defaultOpen={false}
      enabled={enabled}
      summary={enabled ? (effect.mixed?.includes("blinkMode") ? "Mixed" : modeLabel) : "Off"}
      actions={
        <>
          {blinkMode.overridden && (
            <SharedButton label="motion" onClick={() => onResetSideKey("blinkMode")} />
          )}
          <Switch
            label="Toggle motion"
            mixed={effect.switches?.motion}
            checked={enabled}
            onChange={(on) =>
              onUpdate(
                on
                  ? {
                      blinkMode:
                        readEffectValue(effect, side, "savedMotion").value ?? lastActiveRef.current,
                    }
                  : { blinkMode: "off", savedMotion: modeVal },
                true,
              )
            }
          />
        </>
      }
    >
      <div className={styles.sliderStack}>
        <div className={styles.pairGrid}>
          <ScrubBar
            label="Speed"
            {...effectSlider(props, "cycles", 24)}
            min={6}
            max={60}
            unit="/min"
          />
          <ScrubBar
            label="Contrast"
            {...effectSlider(props, "depth", 70)}
            min={15}
            max={100}
            unit="%"
          />
        </div>

        <div className={styles.pairGrid}>
          <ScrubBar
            label="Smooth"
            {...effectSlider(props, "blinkSmooth", 75)}
            min={0}
            max={100}
            unit="%"
          />
          <ScrubBar
            label="Duty"
            {...effectSlider(props, "blinkDuty", 50)}
            min={15}
            max={85}
            unit="%"
          />
        </div>
      </div>

      <div className={styles.sliderStack}>
        <ChoiceSelect<BlinkMode>
          label="Mode"
          mixed={effect.mixed?.includes("blinkMode")}
          value={modeVal}
          options={ACTIVE_BLINK_MODES}
          onChange={(v) => onUpdate({ blinkMode: v }, true)}
        />

        {side !== null && modeVal === "wave" && (
          <ChoiceSelect<"contour" | "zone">
            label="Origin"
            labelNote={
              section?.waveOrigin && (
                <SharedButton label="origin" onClick={() => onResetSideKey("waveOrigin")} />
              )
            }
            mixed={effect.mixed?.includes("waveOrigin")}
            value={section?.waveOrigin ?? "contour"}
            options={[
              { label: "Entire contour", value: "contour" },
              { label: "Segment start", value: "zone" },
            ]}
            onChange={(waveOrigin) => onUpdate({ waveOrigin }, true)}
          />
        )}
        <BlinkDetailControls
          effect={effect}
          side={side}
          modeVal={modeVal}
          hasFringe={hasFringe}
          onUpdate={onUpdate}
          onResetSideKey={onResetSideKey}
        />
      </div>
    </AccordionCard>
  );
}
