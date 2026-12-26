import { AccordionCard } from "../ui/accordion-card.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { SharedButton } from "../ui/shared-button.js";
import { Switch } from "../ui/switch.js";
import { effectSlider, type GarlandSubCardProps, readEffectValue } from "./effect-value.js";
import styles from "./inspectors.module.css";
import { DEFAULT_LIMITS } from "./param-limits.js";
import { OverflowHint } from "./section-override-note.js";

export function SagCard(props: GarlandSubCardProps) {
  const {
    effect,
    side,
    isTinsel = false,
    limits = DEFAULT_LIMITS,
    onUpdate,
    onResetSideKey,
  } = props;

  const sag = readEffectValue(effect, side, "sag");
  const defaultSag = isTinsel ? 0 : 12;
  const sagVal = sag.value ?? defaultSag;
  const mixed = Boolean(effect.switches?.sag);
  const active = sagVal > 0 || mixed;
  const summary = !active ? "Off" : mixed || effect.mixed?.includes("sag") ? "Mixed" : `${sagVal}%`;

  return (
    <AccordionCard
      title="Sag"
      defaultOpen={false}
      enabled={active}
      summary={summary}
      titleNote={
        !active && sag.overridden ? (
          <SharedButton label="sag" onClick={() => onResetSideKey("sag")} />
        ) : undefined
      }
      toggle={
        <Switch
          label="Toggle sag"
          mixed={mixed}
          checked={sagVal > 0}
          onChange={(on) =>
            onUpdate(
              on
                ? { sag: readEffectValue(effect, side, "savedSag").value ?? 12 }
                : { sag: 0, savedSag: sagVal },
              true,
            )
          }
        />
      }
    >
      {side === null && sagVal > 0 && (
        <OverflowHint
          direction="sag"
          effect={effect}
          isDisabled={(local) => local?.sag === 0}
          disablePatch={{ sag: 0 }}
        />
      )}
      <div className={styles.pairGrid}>
        <ScrubBar
          label="Sag"
          {...effectSlider(props, "sag", 12, undefined, { value: sagVal })}
          min={2}
          max={35}
          unit="%"
        />
        <ScrubBar
          label="Arcs"
          {...effectSlider(props, "spansCount", 2)}
          min={limits.arcs.min}
          max={limits.arcs.max}
        />
      </div>
    </AccordionCard>
  );
}
