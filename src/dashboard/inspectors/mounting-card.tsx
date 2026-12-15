import {
  type BulbOrientation,
  type EffectParams,
  type FringeAlign,
  type FringeMix,
  type LightMounting,
  lightSectionParams,
  MOUNT_KEYS,
  mountLengthPercent,
  ownsMounting,
  resolveLightMounting,
  STAKE_HEIGHT,
  sectionLightMounting,
} from "../../shared/index.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { ChoiceSelect } from "../ui/choice-select.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { SharedButton } from "../ui/shared-button.js";
import { type GarlandSubCardProps, readEffectValue } from "./effect-value.js";
import styles from "./inspectors.module.css";
import { DEFAULT_LIMITS } from "./param-limits.js";
import { OverflowHint, sectionOverrideNote } from "./section-override-note.js";

const MOUNTS = [
  { value: "wire", label: "On wire" },
  { value: "hanging", label: "Hanging" },
  { value: "stakes", label: "Stakes" },
] as const;

const ORIENTATIONS = [
  { value: "down", label: "Down" },
  { value: "up", label: "Up" },
  { value: "left", label: "Left" },
  { value: "right", label: "Right" },
  { value: "alternating", label: "Alternating" },
  { value: "mixed", label: "Mixed" },
] as const;

const CONTOUR_ORIENTATIONS = [
  ...ORIENTATIONS.slice(0, 4),
  { value: "inward", label: "Inward" },
  { value: "outward", label: "Outward" },
  ...ORIENTATIONS.slice(4),
] as const;

const MIX_OPTIONS = [
  { value: "strand", label: "Per strand" },
  { value: "bulb", label: "Per bulb" },
] as const;

const ALIGN_OPTIONS = [
  { value: "sag", label: "Follow sag" },
  { value: "flat", label: "Flat bottom" },
] as const;

const TYPE_KEYS = ["mounting", "fringePct"] as const;

const GROUP_KEYS = [...MOUNT_KEYS, "bulbOrientation"] as const;

interface MountingProps extends GarlandSubCardProps {
  closed?: boolean;
  contourSectionCount?: number;
}

export function MountingCard({
  effect,
  side,
  limits,
  onUpdate,
  onResetSideKey,
  contourSectionCount,
  closed = false,
}: MountingProps) {
  const section = side === null ? undefined : effect.sideOverrides?.[side];
  const baseMount = resolveLightMounting(
    effect,
    effect.type === "fringe" || effect.kind === "fringe",
  );
  const mounting = section ? sectionLightMounting(baseMount, section) : baseMount;

  const orientation = readEffectValue(effect, side, "bulbOrientation");
  const options = closed ? CONTOUR_ORIENTATIONS : ORIENTATIONS;
  const defaultOrientation = mounting === "stakes" ? "up" : "down";
  const direction =
    options.find(({ value }) => value === orientation.value)?.value ?? defaultOrientation;

  const note = sectionOverrideNote(effect, contourSectionCount, TYPE_KEYS);
  const independent = ownsMounting(section);

  const mountLabel = MOUNTS.find((m) => m.value === mounting)?.label;

  return (
    <AccordionCard
      title="Mounting"
      defaultOpen={false}
      summary={effect.mixed?.includes("mounting") ? "Mixed" : mountLabel}
      collapsedNote={
        side === null &&
        sectionOverrideNote(effect, contourSectionCount, GROUP_KEYS, {
          side,
          group: true,
        })
      }
    >
      <div className={styles.sliderStack}>
        <ChoiceSelect<LightMounting>
          label="Type"
          mixed={effect.mixed?.includes("mounting")}
          labelNote={
            independent ? (
              <SharedButton label="mounting" onClick={() => onResetSideKey("mounting")} />
            ) : (
              note
            )
          }
          value={mounting}
          options={MOUNTS}
          onChange={(value) =>
            onUpdate(
              {
                mounting: value,
                ...(side === null &&
                  value === "stakes" &&
                  mounting === "wire" && { fringeBulbs: 1 }),
              },
              true,
            )
          }
        />
        {side === null && !effect.mixed?.includes("mounting") && mounting !== "wire" && (
          <OverflowHint
            direction={mounting === "stakes" ? "up" : "down"}
            effect={effect}
            isDisabled={(local) => local?.mounting === "wire"}
            disablePatch={{ mounting: "wire" }}
          />
        )}
        <ChoiceSelect<BulbOrientation>
          label="Bulb orientation"
          mixed={effect.mixed?.includes("bulbOrientation")}
          labelNote={
            orientation.overridden ? (
              <SharedButton
                label="bulb orientation"
                onClick={() => onResetSideKey("bulbOrientation")}
              />
            ) : (
              sectionOverrideNote(effect, contourSectionCount, ["bulbOrientation"])
            )
          }
          value={direction}
          options={options}
          onChange={(bulbOrientation) => onUpdate({ bulbOrientation }, true)}
        />

        {!effect.mixed?.includes("mounting") && mounting !== "wire" && (
          <SupportControls
            effect={effect}
            side={side}
            limits={limits}
            onUpdate={onUpdate}
            onResetSideKey={onResetSideKey}
            contourSectionCount={contourSectionCount}
            mounting={mounting}
          />
        )}
      </div>
    </AccordionCard>
  );
}

function mixedValue(mixed?: boolean) {
  return mixed ? () => "Mixed" : undefined;
}

function supportNote(
  { effect, side, onResetSideKey, contourSectionCount }: MountingProps,
  section: EffectParams | undefined,
  independent: boolean,
  key: "fringeMix" | "fringeAlign",
  label: string,
) {
  if (independent) return null;
  if (section?.[key] !== undefined)
    return <SharedButton label={label} onClick={() => onResetSideKey(key)} />;

  return sectionOverrideNote(effect, contourSectionCount, [key], { side });
}

function SupportOptions(
  props: MountingProps & {
    mounting: LightMounting;
    values: EffectParams;
    section: EffectParams | undefined;
    independent: boolean;
    bulbsVal: number;
  },
) {
  const { effect, mounting, values, section, independent, bulbsVal, onUpdate } = props;

  return (
    <>
      {bulbsVal > 1 && (
        <ChoiceSelect<FringeMix>
          label="Coloring"
          mixed={effect.mixed?.includes("fringeMix")}
          labelNote={supportNote(props, section, independent, "fringeMix", "coloring")}
          value={values.fringeMix === "seq" ? "bulb" : (values.fringeMix ?? "strand")}
          options={MIX_OPTIONS}
          onChange={(fringeMix) => onUpdate({ fringeMix }, true)}
        />
      )}
      {mounting === "hanging" && (values.sag ?? 0) > 0 && (
        <ChoiceSelect<FringeAlign>
          label="Bottom Alignment"
          mixed={effect.mixed?.includes("fringeAlign")}
          labelNote={supportNote(props, section, independent, "fringeAlign", "bottom alignment")}
          value={values.fringeAlign ?? "sag"}
          options={ALIGN_OPTIONS}
          onChange={(fringeAlign) => onUpdate({ fringeAlign }, true)}
        />
      )}
    </>
  );
}

function SupportControls(props: MountingProps & { mounting: LightMounting }) {
  const {
    effect,
    side,
    limits = DEFAULT_LIMITS,
    onUpdate,
    onResetSideKey,
    contourSectionCount,
    mounting,
  } = props;
  const section = side === null ? undefined : effect.sideOverrides?.[side];
  const values = section ? lightSectionParams(effect, section) : effect;
  const independent = ownsMounting(section);
  const stakes = mounting === "stakes";
  const defaultBulbs = stakes ? 1 : 4;
  const bulbsVal = values.fringeBulbs ?? defaultBulbs;
  const lengthVal = mountLengthPercent(values, mounting);
  const bulbsLimit = limits.strandBulbs(lengthVal, values.size ?? 24);

  return (
    <>
      <div className={side !== null ? styles.sliderStack : styles.pairGrid}>
        <ScrubBar
          label={stakes ? "Height" : "Length"}
          labelNote={sectionOverrideNote(effect, contourSectionCount, ["mountLength"])}
          value={lengthVal}
          formatValue={mixedValue(effect.mixed?.includes("mountLength"))}
          min={5}
          max={60}
          unit="%"
          defaultValue={stakes ? STAKE_HEIGHT : 18}
          overridden={!independent && section?.mountLength !== undefined}
          onChange={(mountLength) => onUpdate({ mountLength }, false)}
          onCommit={(mountLength) => onUpdate({ mountLength }, true)}
          onResetOverride={() => onResetSideKey("mountLength")}
        />
        <ScrubBar
          label="Bulbs"
          labelNote={sectionOverrideNote(effect, contourSectionCount, ["fringeBulbs"])}
          value={bulbsVal}
          formatValue={mixedValue(effect.mixed?.includes("fringeBulbs"))}
          min={bulbsLimit.min}
          max={bulbsLimit.max}
          defaultValue={defaultBulbs}
          overridden={!independent && section?.fringeBulbs !== undefined}
          onChange={(fringeBulbs) => onUpdate({ fringeBulbs }, false)}
          onCommit={(fringeBulbs) => onUpdate({ fringeBulbs }, true)}
          onResetOverride={() => onResetSideKey("fringeBulbs")}
        />
      </div>

      <SupportOptions
        {...props}
        values={values}
        section={section}
        independent={independent}
        bulbsVal={bulbsVal}
      />
    </>
  );
}
