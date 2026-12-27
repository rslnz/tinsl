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
  type StrandDirection,
  sectionLightMounting,
  strandDirection,
  strandThickness,
} from "../../shared/index.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { ChoiceSelect } from "../ui/choice-select.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { SharedButton } from "../ui/shared-button.js";
import { effectSlider, type GarlandSubCardProps, readEffectValue } from "./effect-value.js";
import styles from "./inspectors.module.css";
import { DEFAULT_LIMITS } from "./param-limits.js";
import { OverflowHint, sectionOverrideNote } from "./section-override-note.js";

const MOUNTS = [
  { value: "wire", label: "On wire" },
  { value: "hanging", label: "Strands" },
] as const;

const POINT_MOUNTS = [
  { value: "wire", label: "Single" },
  { value: "hanging", label: "Strand" },
] as const;

const DIRECTIONS = [
  { value: "down", label: "Down" },
  { value: "up", label: "Up" },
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

const ALIGN_DOWN = [
  { value: "sag", label: "Follow sag" },
  { value: "flat", label: "Flat bottom" },
] as const;

const ALIGN_UP = [
  { value: "sag", label: "Follow sag" },
  { value: "flat", label: "Flat top" },
] as const;

const TYPE_KEYS = ["mounting"] as const;

const GROUP_KEYS = [...MOUNT_KEYS, "bulbOrientation"] as const;

interface MountingProps extends GarlandSubCardProps {
  point?: boolean;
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
  point = false,
}: MountingProps) {
  const section = side === null ? undefined : effect.segmentOverrides?.[side];
  const baseMount = resolveLightMounting(effect);
  const mounting = section ? sectionLightMounting(baseMount, section) : baseMount;

  const values = section ? lightSectionParams(effect, section) : effect;
  const dir = strandDirection(values);
  const orientation = readEffectValue(effect, side, "bulbOrientation");
  const options = closed ? CONTOUR_ORIENTATIONS : ORIENTATIONS;
  const defaultOrientation = mounting === "hanging" && dir === "up" ? "up" : "down";
  const direction =
    options.find(({ value }) => value === orientation.value)?.value ?? defaultOrientation;

  const note = sectionOverrideNote(effect, contourSectionCount, TYPE_KEYS);
  const independent = ownsMounting(section);

  const mounts = point ? POINT_MOUNTS : MOUNTS;
  const mountLabel = mounts.find((m) => m.value === mounting)?.label;

  return (
    <AccordionCard
      title="Mounting"
      defaultOpen={false}
      summary={effect.mixed?.includes("mounting") ? "Mixed" : mountLabel}
      collapsedNote={
        side === null &&
        sectionOverrideNote(effect, contourSectionCount, GROUP_KEYS, { group: true })
      }
    >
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
        options={mounts}
        onChange={(mounting) => onUpdate({ mounting }, true)}
      />
      {!point && side === null && !effect.mixed?.includes("mounting") && mounting !== "wire" && (
        <OverflowHint
          direction={dir}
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
          point={point}
          section={section}
          values={values}
          independent={independent}
          dir={dir}
        />
      )}
    </AccordionCard>
  );
}

interface SupportContext extends MountingProps {
  section: EffectParams | undefined;
  values: EffectParams;
  independent: boolean;
  dir: StrandDirection;
}

function supportNote(
  { effect, side, onResetSideKey, contourSectionCount, section, independent }: SupportContext,
  key: "mountDirection" | "fringeMix" | "fringeAlign",
  label: string,
) {
  if (independent) return null;
  if (section?.[key] !== undefined)
    return <SharedButton label={label} onClick={() => onResetSideKey(key)} />;
  if (side !== null) return null;
  return sectionOverrideNote(effect, contourSectionCount, [key]);
}

function SupportOptions(props: SupportContext & { bulbsVal: number }) {
  const { effect, values, bulbsVal, dir, onUpdate } = props;

  return (
    <>
      {bulbsVal > 1 && (
        <ChoiceSelect<FringeMix>
          label="Coloring"
          mixed={effect.mixed?.includes("fringeMix")}
          labelNote={supportNote(props, "fringeMix", "coloring")}
          value={values.fringeMix === "seq" ? "bulb" : (values.fringeMix ?? "strand")}
          options={MIX_OPTIONS}
          onChange={(fringeMix) => onUpdate({ fringeMix }, true)}
        />
      )}
      {(values.sag ?? 0) > 0 && (
        <ChoiceSelect<FringeAlign>
          label="Alignment"
          mixed={effect.mixed?.includes("fringeAlign")}
          labelNote={supportNote(props, "fringeAlign", "alignment")}
          value={values.fringeAlign ?? "sag"}
          options={dir === "up" ? ALIGN_UP : ALIGN_DOWN}
          onChange={(fringeAlign) => onUpdate({ fringeAlign }, true)}
        />
      )}
    </>
  );
}

function SupportControls(props: SupportContext) {
  const {
    effect,
    side,
    limits = DEFAULT_LIMITS,
    onUpdate,
    contourSectionCount,
    section,
    values,
    independent,
    dir,
  } = props;

  const lengthVal = mountLengthPercent(values);
  const widthVal = strandThickness(values);

  const bulbsLimit = limits.strandBulbs(lengthVal, values.size ?? 24);
  const defaultBulbs = Math.min(4, bulbsLimit.max);
  const bulbsVal = values.fringeBulbs ?? defaultBulbs;

  const lengthAndBulbs = (
    <>
      <ScrubBar
        label="Length"
        labelNote={sectionOverrideNote(effect, contourSectionCount, ["mountLength"])}
        {...effectSlider(props, "mountLength", 18, undefined, {
          value: lengthVal,
          overridden: !independent && section?.mountLength !== undefined,
        })}
        min={5}
        max={60}
        unit="%"
      />
      <ScrubBar
        label="Bulbs"
        labelNote={sectionOverrideNote(effect, contourSectionCount, ["fringeBulbs"])}
        {...effectSlider(props, "fringeBulbs", defaultBulbs, undefined, {
          value: bulbsVal,
          overridden: !independent && section?.fringeBulbs !== undefined,
        })}
        min={bulbsLimit.min}
        max={Math.max(bulbsLimit.max, bulbsVal)}
      />
    </>
  );

  return (
    <>
      <ChoiceSelect<StrandDirection>
        label="Direction"
        mixed={effect.mixed?.includes("mountDirection")}
        labelNote={supportNote(props, "mountDirection", "direction")}
        value={dir}
        options={DIRECTIONS}
        onChange={(mountDirection) => onUpdate({ mountDirection }, true)}
      />

      {side !== null ? lengthAndBulbs : <div className={styles.pairGrid}>{lengthAndBulbs}</div>}

      <ScrubBar
        label="Thickness"
        labelNote={sectionOverrideNote(effect, contourSectionCount, ["strandWidth"])}
        {...effectSlider(props, "strandWidth", 1, undefined, {
          value: widthVal,
          overridden: !independent && section?.strandWidth !== undefined,
        })}
        min={1}
        max={6}
        step={0.5}
        unit="px"
      />

      {!props.point && <SupportOptions {...props} bulbsVal={bulbsVal} />}
    </>
  );
}
