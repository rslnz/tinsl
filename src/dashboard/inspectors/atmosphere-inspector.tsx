import { type AtmosphereLayer, COLOR_PRESETS } from "../../shared/index.js";
import {
  ATMO_PRESETS,
  DEFAULT_FOG_COLOR,
  DYNAMIC_DEFAULTS,
  FOG_DEFAULTS,
  fogOn,
  MAX_SPEED,
  WIND_DEFAULTS,
} from "../../shared/widget/atmosphere-presets.js";
import { SHARED_FLAKE_OPTIONS } from "../state/presets.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { Button } from "../ui/button.js";
import { ChoiceSelect } from "../ui/choice-select.js";
import { ColorEditor } from "../ui/color-editor.js";
import { ColorField } from "../ui/color-field.js";
import { FlakeShapeIcon } from "../ui/flake-shape-icon.js";
import { ICON_SIZE } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { SeedCard } from "../ui/seed-control.js";
import { useShapePool } from "../ui/shape-pool-editor.js";
import { Switch } from "../ui/switch.js";
import { bindSlider } from "./effect-value.js";
import styles from "./inspectors.module.css";
import { DEFAULT_LIMITS, formatGlow, type ShapeLimits } from "./param-limits.js";
import { GustsCard, WindCard } from "./wind-controls.js";

const HAZE_COLOR_PRESETS = [
  ["Ice mist", DEFAULT_FOG_COLOR],
  ["Cool smoke", "#8c939e"],
  ["Charcoal", "#4a4e57"],
  ["Warm ash", "#8c7f73"],
  ["Desert sand", "#d4b483"],
  ["Golden glow", "#f5d796"],
] as const;

export interface AtmoControlsProps {
  weather: AtmosphereLayer;
  onUpdate: (patch: Partial<AtmosphereLayer>, record?: boolean) => void;
}

interface AtmosphereControlsProps extends AtmoControlsProps {
  limits?: ShapeLimits;
}

function PresetsCard({ onUpdate }: Pick<AtmoControlsProps, "onUpdate">) {
  return (
    <AccordionCard title="Presets" defaultOpen={false}>
      <div className={styles.presetGrid}>
        {ATMO_PRESETS.map((preset) => (
          <Button
            key={preset.id}
            onClick={() =>
              onUpdate(
                {
                  ...WIND_DEFAULTS,
                  ...DYNAMIC_DEFAULTS,
                  dynamicWind: false,
                  variableWind: true,
                  particlesEnabled: true,
                  fogEnabled: undefined,
                  fogMode: "mist",
                  fogScale: FOG_DEFAULTS.fogScale,
                  turbulence: FOG_DEFAULTS.turbulence,
                  hazeColor: undefined,
                  ...(preset.patch.particlesEnabled === false
                    ? {}
                    : { assets: [], poolOrder: undefined }),
                  ...preset.patch,
                },
                true,
              )
            }
          >
            <FlakeShapeIcon shape={preset.shapeIcon} size={ICON_SIZE.sm} />
            <span>{preset.label}</span>
          </Button>
        ))}
      </div>
    </AccordionCard>
  );
}

function FogCard({ weather, onUpdate }: AtmoControlsProps) {
  const enabled = fogOn(weather);
  const color = weather.hazeColor ?? DEFAULT_FOG_COLOR;
  function toggle(on: boolean) {
    onUpdate(
      {
        fogEnabled: on,
        haze: on ? weather.haze || FOG_DEFAULTS.haze : weather.haze,
      },
      true,
    );
  }

  return (
    <AccordionCard
      title="Fog"
      enabled={enabled}
      summary={enabled ? undefined : "Off"}
      toggle={<Switch label="Toggle Fog" checked={enabled} onChange={toggle} />}
    >
      <ChoiceSelect
        label="Material"
        value={weather.fogMode ?? "mist"}
        options={[
          { label: "Mist", value: "mist" },
          { label: "Fog", value: "fog" },
        ]}
        onChange={(fogMode) => onUpdate({ fogMode }, true)}
      />
      <ScrubBar
        label="Density"
        value={weather.haze ?? FOG_DEFAULTS.haze}
        defaultValue={FOG_DEFAULTS.haze}
        min={0}
        max={100}
        unit="%"
        onChange={(v) => onUpdate({ fogEnabled: true, haze: v }, false)}
        onCommit={(v) => onUpdate({ fogEnabled: true, haze: v }, true)}
      />
      <div className={styles.pairGrid}>
        <ScrubBar
          label="Scale"
          value={weather.fogScale ?? FOG_DEFAULTS.fogScale}
          defaultValue={FOG_DEFAULTS.fogScale}
          min={25}
          max={250}
          unit="%"
          {...bindSlider(onUpdate, "fogScale")}
        />
        <ScrubBar
          label="Turbulence"
          value={weather.turbulence ?? FOG_DEFAULTS.turbulence}
          defaultValue={FOG_DEFAULTS.turbulence}
          min={0}
          max={100}
          unit="%"
          {...bindSlider(onUpdate, "turbulence")}
        />
      </div>
      <ColorField
        label="Color"
        pickerLabel="Fog color"
        color={color}
        shades={HAZE_COLOR_PRESETS}
        onPick={(hazeColor, record = true) => onUpdate({ hazeColor }, record)}
      />
    </AccordionCard>
  );
}

function ParticleMotion({ weather, onUpdate }: AtmoControlsProps) {
  return (
    <>
      <ScrubBar
        label="Fall speed"
        value={weather.speed}
        min={-MAX_SPEED}
        max={MAX_SPEED}
        step={1}
        unit="px/s"
        defaultValue={45}
        {...bindSlider(onUpdate, "speed")}
      />
      <div className={styles.pairGrid}>
        <ScrubBar
          label="Sway"
          value={weather.sway ?? 50}
          min={0}
          max={100}
          unit="%"
          defaultValue={50}
          {...bindSlider(onUpdate, "sway")}
        />
        <ScrubBar
          label="Spin"
          value={weather.spin ?? 35}
          min={0}
          max={100}
          unit="%"
          defaultValue={35}
          {...bindSlider(onUpdate, "spin")}
        />
      </div>
      <ScrubBar
        label="Glow"
        value={weather.glow ?? 20}
        formatValue={formatGlow}
        min={0}
        max={100}
        step={20}
        editable={false}
        defaultValue={20}
        {...bindSlider(onUpdate, "glow")}
      />
    </>
  );
}

function ParticlesCard({ weather, onUpdate, limits }: AtmoControlsProps & { limits: ShapeLimits }) {
  const pool = useShapePool({
    kind: "flake",
    options: SHARED_FLAKE_OPTIONS,
    selectedShapes: weather.flakeShapes ?? (weather.assets?.length ? [] : ["dot"]),
    assets: weather.assets ?? [],
    poolOrder: weather.poolOrder,
    shapeMode: weather.shapeMode ?? "random",
    onChangeShapes: (nextShapes, nextOrder, nextAssets) =>
      onUpdate(
        {
          flakeShapes: nextShapes,
          poolOrder: nextOrder,
          ...(nextAssets && { assets: nextAssets }),
        },
        true,
      ),
    onReorderPool: (nextOrder) => onUpdate({ poolOrder: nextOrder }, true),
    onChangeMode: (mode) => onUpdate({ shapeMode: mode }, true),
  });

  return (
    <>
      <AccordionCard
        title="Particles"
        enabled={weather.particlesEnabled !== false}
        summary={weather.particlesEnabled === false ? "Off" : undefined}
        toggle={
          <Switch
            label="Toggle particles"
            checked={weather.particlesEnabled !== false}
            onChange={(particlesEnabled) => onUpdate({ particlesEnabled }, true)}
          />
        }
      >
        <div className={styles.pairGrid}>
          <ScrubBar
            label="Count"
            value={weather.density}
            min={limits.weatherCount.min}
            max={limits.weatherCount.max}
            step={1}
            defaultValue={120}
            {...bindSlider(onUpdate, "density")}
          />
          <ScrubBar
            label="Size"
            value={weather.size}
            min={limits.weatherSize.min}
            max={limits.weatherSize.max}
            unit="px"
            defaultValue={10}
            {...bindSlider(onUpdate, "size")}
          />
        </div>
        <ScrubBar
          label="Size variation"
          value={weather.jitter}
          min={0}
          max={100}
          unit="%"
          defaultValue={50}
          {...bindSlider(onUpdate, "jitter")}
        />

        {pool.editor}

        <ColorEditor
          colors={weather.colors}
          colorMode={weather.colorMode ?? "random"}
          presets={COLOR_PRESETS}
          onChangeColors={(colors, record = true) => onUpdate({ colors }, record)}
          onChangeMode={(colorMode) => onUpdate({ colorMode }, true)}
        />
        <ParticleMotion weather={weather} onUpdate={onUpdate} />
      </AccordionCard>
      {pool.dialog}
    </>
  );
}

export function AtmosphereControls({
  weather,
  limits = DEFAULT_LIMITS,
  onUpdate,
}: AtmosphereControlsProps) {
  return (
    <>
      <PresetsCard onUpdate={onUpdate} />
      <AccordionCard title="General" preferenceKey="atmosphere-general">
        <ScrubBar
          label="Opacity"
          value={weather.opacity ?? 100}
          min={15}
          max={100}
          unit="%"
          defaultValue={100}
          {...bindSlider(onUpdate, "opacity")}
        />
      </AccordionCard>

      <ParticlesCard weather={weather} onUpdate={onUpdate} limits={limits} />
      <FogCard weather={weather} onUpdate={onUpdate} />
      <WindCard weather={weather} onUpdate={onUpdate} />
      <GustsCard weather={weather} onUpdate={onUpdate} />
      <SeedCard
        seed={weather.seed}
        preferenceKey="atmosphere-advanced"
        onCommit={(seed) => onUpdate({ seed }, true)}
      />
    </>
  );
}
