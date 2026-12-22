import { windChances } from "../../shared/widget/atmosphere-presets.js";
import type { AtmosphereLayer } from "../../shared/widget/schema.js";
import { ScrubValue } from "../ui/scrub-value.js";
import styles from "./wind-controls.module.css";
import { WindTrack } from "./wind-track.js";

type Limits = { windCalm: number; windStrong: number };
function move(start: Limits, edge: "left" | "right", x: number) {
  const pos = Math.min(100, Math.max(0, x));
  return edge === "left"
    ? { ...start, windCalm: Math.min(pos, 100 - start.windStrong) }
    : { ...start, windStrong: Math.min(100 - pos, 100 - start.windCalm) };
}

export function WindChances({
  weather,
  onUpdate,
}: {
  weather: AtmosphereLayer;
  onUpdate: (patch: Partial<AtmosphereLayer>, record?: boolean) => void;
}) {
  const { calm, weak, strong } = windChances(weather);
  const start = { windCalm: calm, windStrong: strong };
  function value(label: string, v: number, max: number, edit: (x: number) => Limits) {
    return (
      <div className={styles.entry}>
        <span>{label}</span>
        <ScrubValue
          label={`${label} chance`}
          display={`${v}%`}
          value={v}
          min={0}
          max={max}
          disabled={false}
          commit={(next) => onUpdate(edit(Math.round(next)), true)}
        />
      </div>
    );
  }

  return (
    <fieldset className={styles.chances}>
      <legend title="Drag the dividers to set how often each wind speed range is selected.">
        Wind speed probabilities
      </legend>
      <div className={styles.distribution}>
        {value("Calm", calm, 100 - strong, (x) => move(start, "left", x))}
        {value("Light", weak, 100, (x) => {
          const rest = 100 - x;
          const windCalm = Math.round(rest * (calm + strong ? calm / (calm + strong) : 0.5));
          return { windCalm, windStrong: rest - windCalm };
        })}
        {value("Strong", strong, 100 - calm, (x) => move(start, "right", 100 - x))}
        <WindTrack
          zones
          lower={calm}
          upper={100 - strong}
          min={0}
          max={100}
          unit="%"
          labels={["Calm / light wind", "Light / strong wind"]}
          onUpdate={({ lower, upper }, record) =>
            onUpdate({ windCalm: lower, windStrong: 100 - upper }, record)
          }
        />
      </div>
    </fieldset>
  );
}
