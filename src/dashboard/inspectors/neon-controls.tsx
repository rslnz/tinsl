import { useCallback } from "react";
import { COLOR_PRESETS } from "../../shared/index.js";
import {
  DEFAULT_SEGMENT_LENGTH,
  lineColor,
  MAX_NEON_LINES,
  type Neon,
  pointNeon,
  toggleNeonMotion,
} from "../../shared/widget/neon.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { ChoiceSelect } from "../ui/choice-select.js";
import { ColorEditor } from "../ui/color-editor.js";
import { FieldRow } from "../ui/field-row.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { Select } from "../ui/select.js";
import { Switch } from "../ui/switch.js";
import styles from "./inspectors.module.css";

const COLOR_MODES = [
  { value: "single", label: "Single color" },
  { value: "sections", label: "Sections" },
  { value: "gradient", label: "Gradient" },
] as const;

const MULTI_MODES = COLOR_MODES.map((option) =>
  option.value === "single" ? { ...option, label: "Per line" } : option,
);

const MOTIONS = [
  { value: "pulse", label: "Pulse" },
  { value: "flow", label: "Flow" },
  { value: "segment", label: "Moving segment" },
  { value: "chase", label: "Chase" },
  { value: "flicker", label: "Flicker" },
  { value: "ignition", label: "Ignition" },
] as const;

interface NeonControlsProps {
  value: Neon;
  hover: (part: `neon:${number}` | null) => void;
  closed: boolean;
  point?: boolean;
  onUpdate: (patch: Partial<Neon>, record?: boolean) => void;
}

type NumericField = {
  [K in keyof Neon]-?: NonNullable<Neon[K]> extends number ? K : never;
}[keyof Neon];

function NeonColors({
  hover,
  value,
  onUpdate,
  perLine,
}: Omit<NeonControlsProps, "closed"> & { perLine: boolean }) {
  const onLineHover = useCallback(
    (index: number | null) => hover(index === null ? null : `neon:${index}`),
    [hover],
  );
  return (
    <ColorEditor
      key={perLine ? "lines" : "palette"}
      colors={
        perLine ? Array.from({ length: value.strips }, (_, i) => lineColor(value, i)) : value.colors
      }
      fixedCount={perLine}
      onLineHover={perLine && value.strips > 1 ? onLineHover : undefined}
      maxColors={8}
      presets={perLine ? undefined : COLOR_PRESETS}
      showOrderToggle={false}
      onChangeColors={(colors, record = true) => {
        if (!perLine) return onUpdate({ colors }, record);
        const lineColors = [...colors, ...(value.lineColors?.slice(colors.length) ?? [])];
        onUpdate({ lineColors, color: colors[0] ?? value.color }, record);
      }}
    />
  );
}

export function NeonControls(props: NeonControlsProps) {
  if (props.point) props = { ...props, value: pointNeon(props.value) };
  const { value, onUpdate } = props;
  function slider(field: NumericField, label: string, min = 0, max = 100, unit = "%") {
    return (
      <ScrubBar
        label={label}
        min={min}
        max={max}
        unit={unit}
        editable
        value={value[field] ?? (field === "segmentLength" ? DEFAULT_SEGMENT_LENGTH : 0)}
        onChange={(next) =>
          onUpdate({ [field]: field === "strips" ? Math.round(next) : next }, false)
        }
        onCommit={(next) =>
          onUpdate({ [field]: field === "strips" ? Math.round(next) : next }, true)
        }
      />
    );
  }

  return (
    <>
      <Lines value={value} slider={slider} point={props.point} />
      <Colors {...props} slider={slider} />
      <Motion {...props} slider={slider} />
    </>
  );
}

type Slider = (
  field: NumericField,
  label: string,
  min?: number,
  max?: number,
  unit?: string,
) => React.ReactNode;
type CardProps = NeonControlsProps & { slider: Slider };

function Lines({ value, slider, point }: Pick<CardProps, "value" | "slider" | "point">) {
  return (
    <AccordionCard title={point ? "Appearance" : "Lines"} preferenceKey="neon-tube">
      <div className={styles.pairGrid}>
        {!point && slider("strips", "Count", 1, MAX_NEON_LINES, "")}
        {slider("width", point ? "Size" : "Width", 1, 80, "px")}
      </div>
      {value.strips > 1 && slider("gap", "Gap", 0, 100, "px")}
      <div className={styles.pairGrid}>
        {slider("brightness", "Brightness")}
        {slider("glow", "Glow")}
      </div>
    </AccordionCard>
  );
}

function Colors({ value, onUpdate, hover, slider, point }: CardProps) {
  const multi = value.strips > 1;
  const segment = value.motion === "segment";
  const perLine = segment || value.colorMode === "single";
  const modes = multi ? MULTI_MODES : COLOR_MODES;
  const sections = !segment && value.colorMode === "sections";
  return (
    <AccordionCard title="Color" preferenceKey="neon-color">
      {!segment && !point && (
        <FieldRow label="Color mode">
          <Select<Neon["colorMode"]>
            label="Color mode"
            options={modes}
            value={value.colorMode}
            onChange={(colorMode) => onUpdate({ colorMode }, true)}
          />
        </FieldRow>
      )}
      <NeonColors hover={hover} value={value} onUpdate={onUpdate} perLine={perLine} />
      {sections && (
        <div className={styles.pairGrid}>
          {slider("sectionLength", "Length", 4, 1000, "px")}
          {slider("transition", "Transition")}
        </div>
      )}
      {multi && !perLine && value.colors.length > 1 && slider("colorShift", "Color shift", 0, 99)}
    </AccordionCard>
  );
}

function Motion({ value, onUpdate, closed, slider, point }: CardProps) {
  const enabled = value.motion !== "off";
  const modeLabel = MOTIONS.find((option) => option.value === value.motion)?.label;
  const directional = ["flow", "segment", "chase", "ignition"].includes(value.motion);
  const segment = value.motion === "segment";
  return (
    <AccordionCard
      title="Motion"
      preferenceKey="neon-motion"
      defaultOpen={false}
      enabled={enabled}
      summary={modeLabel ?? "Off"}
      toggle={
        <Switch
          label="Toggle motion"
          checked={enabled}
          onChange={(on) => onUpdate(toggleNeonMotion(value, on), true)}
        />
      }
    >
      <FieldRow label="Animation">
        <Select<Neon["motion"]>
          label="Animation"
          options={
            point ? MOTIONS.filter((m) => m.value === "pulse" || m.value === "flicker") : MOTIONS
          }
          value={value.motion}
          onChange={(motion) => onUpdate({ motion }, true)}
        />
      </FieldRow>
      {directional && (
        <ChoiceSelect<"forward" | "reverse">
          label="Direction"
          value={value.reverse ? "reverse" : "forward"}
          options={[
            { value: "forward", label: "Forward" },
            { value: "reverse", label: "Reverse" },
          ]}
          onChange={(direction) => onUpdate({ reverse: direction === "reverse" }, true)}
        />
      )}
      {closed && value.motion === "ignition" && slider("start", "Start point", 0, 99)}
      <div className={styles.pairGrid}>
        <Timing value={value} onUpdate={onUpdate} closed={closed} />
        {segment ? slider("segmentLength", "Length", 1, 99) : slider("depth", "Dimming")}
      </div>
      {value.strips > 1 && slider("phase", "Phase shift", 0, 99)}
    </AccordionCard>
  );
}

function Timing({ value, onUpdate, closed }: Omit<NeonControlsProps, "hover">) {
  const flicker = value.motion === "flicker";
  const travels = ["segment", "flow", "chase"].includes(value.motion);
  const label = flicker
    ? "Frequency"
    : travels
      ? closed
        ? "Lap time"
        : "Travel time"
      : "Cycle time";
  const field = flicker ? "frequency" : "duration";
  return (
    <ScrubBar
      label={label}
      value={value[field]}
      min={flicker ? 1 : 0.1}
      max={flicker ? 40 : 30}
      inverseLog={!flicker}
      unit={flicker ? " Hz" : " s"}
      onChange={(n) => onUpdate({ [field]: n }, false)}
      onCommit={(n) => onUpdate({ [field]: n }, true)}
    />
  );
}
