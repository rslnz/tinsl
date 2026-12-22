import type { AtmosphereLayer } from "../../shared/index.js";
import {
  DYNAMIC_DEFAULTS,
  GUST_RANGES,
  gustRange,
  MAX_SPEED,
  particleDrift,
} from "../../shared/widget/atmosphere-presets.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { FieldRow } from "../ui/field-row.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { ScrubValue } from "../ui/scrub-value.js";
import { Switch } from "../ui/switch.js";
import styles from "./inspectors.module.css";
import { WindChances } from "./wind-chances.js";
import rangeStyles from "./wind-controls.module.css";
import { WindTrack } from "./wind-track.js";

function duration(seconds: number) {
  if (seconds < 60) return `${seconds}s`;
  return `${seconds % 60 ? "≈" : ""}${Math.round(seconds / 60)}m`;
}

interface Controls {
  weather: AtmosphereLayer;
  onUpdate: (patch: Partial<AtmosphereLayer>, record?: boolean) => void;
}
export function WindCard({ weather, onUpdate }: Controls) {
  const defaults = DYNAMIC_DEFAULTS;
  function windSlider(
    field: keyof typeof defaults,
    label: string,
    min: number,
    max: number,
    unit = "",
  ) {
    const timed = field === "windPeriod" || field === "windHold";
    return (
      <ScrubBar
        label={label}
        min={min}
        max={max}
        unit={unit}
        durationScale={timed}
        formatValue={timed ? duration : field === "windLimit" ? (v) => `±${v}px/s` : undefined}
        value={weather[field] ?? defaults[field]}
        defaultValue={defaults[field]}
        onChange={(v) => onUpdate({ [field]: v }, false)}
        onCommit={(v) => onUpdate({ [field]: v }, true)}
      />
    );
  }

  return (
    <AccordionCard title="Wind" defaultOpen={false}>
      <FieldRow label="Dynamic speed">
        <Switch
          label="Dynamic speed"
          checked={!!weather.dynamicWind}
          onChange={(dynamicWind) => onUpdate({ dynamicWind }, true)}
        />
      </FieldRow>
      {weather.dynamicWind ? (
        <>
          {windSlider("windLimit", "Max speed", 0, MAX_SPEED, "px/s")}
          <div className={styles.pairGrid}>
            {windSlider("windPeriod", "Transition", 1, 3600, "s")}
            {windSlider("windHold", "Hold", 0, 3600, "s")}
          </div>
          <WindChances weather={weather} onUpdate={onUpdate} />
        </>
      ) : (
        <ScrubBar
          label="Speed"
          value={weather.wind}
          min={-MAX_SPEED}
          max={MAX_SPEED}
          step={1}
          unit="px/s"
          defaultValue={0}
          onChange={(wind) => onUpdate({ wind }, false)}
          onCommit={(wind) => onUpdate({ wind }, true)}
        />
      )}
    </AccordionCard>
  );
}

export function GustsCard({ weather, onUpdate }: Controls) {
  const variable = weather.variableWind !== false;
  return (
    <AccordionCard
      title="Gusts"
      defaultOpen={false}
      enabled={variable}
      summary={variable ? undefined : "Off"}
      toggle={
        <Switch
          label="Toggle Gusts"
          checked={variable}
          onChange={(variableWind) => onUpdate({ variableWind }, true)}
        />
      }
    >
      {GUST_RANGES.map((spec) => (
        <GustRange key={spec[2]} spec={spec} weather={weather} onUpdate={onUpdate} />
      ))}
      <ScrubBar
        label="Particle drift"
        min={0}
        max={100}
        unit="%"
        defaultValue={0}
        disabled={weather.particlesEnabled === false}
        value={particleDrift(weather)}
        onChange={(drift) => onUpdate({ drift }, false)}
        onCommit={(drift) => onUpdate({ drift }, true)}
      />
    </AccordionCard>
  );
}

function GustRange({ spec, weather, onUpdate }: Controls & { spec: (typeof GUST_RANGES)[number] }) {
  const [label, low, high, min, max, unit] = spec;
  const { lower, upper } = gustRange(weather, spec);
  const labels: [string, string] = [`${label} minimum`, `${label} maximum`];
  function update(a: number, b: number, record = true) {
    onUpdate({ [low]: a, [high]: b }, record);
  }

  return (
    <div className={rangeStyles.range}>
      <div className={rangeStyles.heading}>
        <span title={high === "gustInterval" ? "Time between gust starts" : undefined}>
          {label}
        </span>
        <ScrubValue
          label={labels[0]}
          value={lower}
          display={lower + unit}
          min={min}
          max={upper}
          disabled={false}
          commit={(x) => update(Math.round(x), upper)}
        />
        <span>–</span>
        <ScrubValue
          label={labels[1]}
          value={upper}
          display={upper + unit}
          min={lower}
          max={max}
          disabled={false}
          commit={(x) => update(lower, Math.round(x))}
        />
      </div>
      <WindTrack
        lower={lower}
        upper={upper}
        min={min}
        max={max}
        labels={labels}
        unit={unit}
        onUpdate={(v, record) => update(v.lower, v.upper, record)}
      />
    </div>
  );
}
