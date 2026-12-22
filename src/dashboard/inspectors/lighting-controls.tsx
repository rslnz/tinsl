import { type Lighting, localTilt, MAX_BEAM_ANGLE } from "../../shared/widget/lighting.js";
import { AccordionCard } from "../ui/accordion-card.js";
import colorStyles from "../ui/color-editor.module.css";
import { ColorPicker } from "../ui/color-picker.js";
import { FieldRow } from "../ui/field-row.js";
import { Popover } from "../ui/popover.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { Select } from "../ui/select.js";
import { Switch } from "../ui/switch.js";
import { AngleDial } from "./angle-dial.js";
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
  discard: () => void;
  value: Lighting;
  closed: boolean;
  freeEnds: boolean;
  onUpdate: (patch: Partial<Lighting>, record?: boolean) => void;
}

type NumericField = {
  [K in keyof Lighting]-?: Lighting[K] extends number ? K : never;
}[keyof Lighting];

export function LightingControls({
  value,
  closed,
  freeEnds,
  onUpdate,
  point,
  mixed,
  mixedEnabled,
  toggle,
  discard,
}: LightingControlsProps) {
  const motionEnabled = !mixedEnabled && value.motion !== "off";
  const motionLabel = MOTIONS.find((option) => option.value === value.motion)?.label;

  function slider(field: NumericField, label: string, min = 0, max = 100, unit = "%") {
    return (
      <ScrubBar
        label={label}
        formatValue={mixed(field) ? () => "Mixed" : undefined}
        min={min}
        max={max}
        unit={unit}
        value={field === "tilt" ? localTilt(value.tilt) : value[field]}
        onChange={(next) => onUpdate({ [field]: next }, false)}
        onCommit={(next) => onUpdate({ [field]: next }, true)}
      />
    );
  }

  return (
    <>
      <AccordionCard title="Light" preferenceKey="lighting-light">
        <FieldRow label="Color" labelNote={mixed("color") ? <small>Mixed</small> : undefined}>
          <Popover
            triggerIcon
            triggerClassName={colorStyles.swatch}
            triggerTitle={mixed("color") ? "Mixed" : value.color}
            triggerLabel={`Light color: ${value.color}`}
            trigger={<span className={colorStyles.tileColor} style={{ background: value.color }} />}
          >
            {(close) => (
              <ColorPicker
                current={value.color}
                onPick={(color, record = true) => onUpdate({ color }, record)}
                onPresetPicked={close}
              />
            )}
          </Popover>
        </FieldRow>
        {slider("intensity", "Intensity")}
        {slider("softness", "Softness")}
      </AccordionCard>

      <AccordionCard title="Geometry" preferenceKey="lighting-geometry">
        {slider("distance", "Reach", 1, 1000, "px")}
        {point ? (
          <>
            <AngleDial
              label="Direction"
              discard={discard}
              value={value.angle}
              disabled={value.beamAngle === 360}
              update={(angle, record) => onUpdate({ angle }, record)}
            />
            {slider("beamAngle", "Beam angle", 5, MAX_BEAM_ANGLE, "°")}
          </>
        ) : (
          <>
            {closed ? (
              <>
                <FieldRow label="Glow side">
                  <Select<Lighting["side"] | "">
                    label="Glow side"
                    options={SIDES}
                    placeholder="Mixed"
                    value={mixed("side") ? "" : value.side}
                    onChange={(side) => side && onUpdate({ side }, true)}
                  />
                </FieldRow>
                {freeEnds && slider("tilt", "Tilt", -90, 90, "°")}
              </>
            ) : (
              <AngleDial
                label="Tilt"
                mixed={mixed("tilt")}
                discard={discard}
                value={value.tilt}
                update={(tilt, record) => onUpdate({ tilt }, record)}
              />
            )}
            {freeEnds && slider("spread", "Spread", -100, 100)}
          </>
        )}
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
        <FieldRow label="Animation">
          <Select<Lighting["motion"] | "">
            label="Animation"
            options={MOTIONS}
            placeholder="Mixed"
            value={mixed("motion") ? "" : value.motion}
            onChange={(motion) => motion && onUpdate({ motion }, true)}
          />
        </FieldRow>
        <div className={styles.pairGrid}>
          {slider("speed", "Speed")}
          {slider("depth", "Depth")}
        </div>
      </AccordionCard>
    </>
  );
}
