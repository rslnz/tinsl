import { type Lighting, localTilt, MAX_BEAM_ANGLE } from "../../shared/widget/lighting.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { ChoiceSelect } from "../ui/choice-select.js";
import { ColorField } from "../ui/color-field.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { Switch } from "../ui/switch.js";
import { AngleDial } from "./angle-dial.js";
import { bindSlider, type NumericKey } from "./effect-value.js";
import styles from "./inspectors.module.css";

const SIDES = [
  { value: "inside", label: "Inside" },
  { value: "outside", label: "Outside" },
] as const;

const MOTIONS = [
  { value: "pulse", label: "Pulse" },
  { value: "flicker", label: "Flicker" },
] as const;

interface LightingControlsProps {
  point: boolean;
  mixed: (field: keyof Lighting) => boolean;
  mixedEnabled: boolean;
  toggle: (on: boolean) => void;
  value: Lighting;
  closed: boolean;
  freeEnds: boolean;
  onUpdate: (patch: Partial<Lighting>, record?: boolean) => void;
}

type LightSlider = (
  field: NumericKey<Lighting>,
  label: string,
  min?: number,
  max?: number,
  unit?: string,
  override?: number,
) => React.ReactNode;

function LightGeometry({
  point,
  closed,
  freeEnds,
  value,
  mixed,
  onUpdate,
  slider,
}: Pick<LightingControlsProps, "point" | "closed" | "freeEnds" | "value" | "mixed" | "onUpdate"> & {
  slider: LightSlider;
}) {
  if (point) {
    return (
      <>
        <AngleDial
          label="Direction"
          value={value.angle}
          disabled={value.beamAngle === 360}
          update={(angle, record) => onUpdate({ angle }, record)}
        />
        {slider("beamAngle", "Beam angle", 5, MAX_BEAM_ANGLE, "°")}
      </>
    );
  }

  return (
    <>
      {closed ? (
        <>
          <ChoiceSelect<Lighting["side"]>
            label="Glow side"
            options={SIDES}
            mixed={mixed("side")}
            value={value.side}
            onChange={(side) => onUpdate({ side }, true)}
          />
          {freeEnds && slider("tilt", "Tilt", -90, 90, "°", localTilt(value.tilt))}
        </>
      ) : (
        <AngleDial
          label="Tilt"
          mixed={mixed("tilt")}
          value={value.tilt}
          update={(tilt, record) => onUpdate({ tilt }, record)}
        />
      )}
      {freeEnds && slider("spread", "Spread", -100, 100)}
    </>
  );
}

export function LightingControls({
  value,
  closed,
  freeEnds,
  onUpdate,
  point,
  mixed,
  mixedEnabled,
  toggle,
}: LightingControlsProps) {
  const motionEnabled = !mixedEnabled && value.motion !== "off";
  const motionLabel = MOTIONS.find((option) => option.value === value.motion)?.label;

  const slider: LightSlider = (field, label, min = 0, max = 100, unit = "%", override) => (
    <ScrubBar
      label={label}
      formatValue={mixed(field) ? () => "Mixed" : undefined}
      min={min}
      max={max}
      unit={unit}
      value={override ?? value[field]}
      {...bindSlider(onUpdate, field)}
    />
  );

  return (
    <>
      <AccordionCard title="Light" preferenceKey="lighting-light">
        <ColorField
          label="Color"
          pickerLabel="Light color"
          color={value.color}
          mixed={mixed("color")}
          onPick={(color, record = true) => onUpdate({ color }, record)}
        />
        {slider("intensity", "Intensity")}
        {slider("softness", "Softness")}
      </AccordionCard>

      <AccordionCard title="Geometry" preferenceKey="lighting-geometry">
        {slider("distance", "Reach", 1, 1000, "px")}
        <LightGeometry
          point={point}
          closed={closed}
          freeEnds={freeEnds}
          value={value}
          mixed={mixed}
          onUpdate={onUpdate}
          slider={slider}
        />
      </AccordionCard>
      <AccordionCard
        title="Motion"
        preferenceKey="lighting-motion"
        defaultOpen={false}
        enabled={mixedEnabled || motionEnabled}
        summary={mixed("motion") ? "Mixed" : (motionLabel ?? "Off")}
        toggle={
          <Switch
            label="Toggle motion"
            checked={motionEnabled}
            mixed={mixedEnabled}
            onChange={toggle}
          />
        }
      >
        <ChoiceSelect<Lighting["motion"]>
          label="Animation"
          options={MOTIONS}
          mixed={mixed("motion")}
          value={value.motion}
          onChange={(motion) => onUpdate({ motion }, true)}
        />
        <div className={styles.pairGrid}>
          {slider("speed", "Speed")}
          {slider("depth", "Depth")}
        </div>
      </AccordionCard>
    </>
  );
}
