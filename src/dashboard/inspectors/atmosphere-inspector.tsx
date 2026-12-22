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
import { ColorEditor } from "../ui/color-editor.js";
import colorStyles from "../ui/color-editor.module.css";
import { ColorPicker } from "../ui/color-picker.js";
import { FieldRow } from "../ui/field-row.js";
import { FlakeShapeIcon } from "../ui/flake-shape-icon.js";
import { ICON_SIZE } from "../ui/icons.js";
import { Popover } from "../ui/popover.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { SeedControl } from "../ui/seed-control.js";
import { Select } from "../ui/select.js";
import { useShapePool } from "../ui/shape-pool-editor.js";
import { Switch } from "../ui/switch.js";
import { CutoutList, type CutoutListProps } from "./cutout-list.js";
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

interface AtmosphereControlsProps {
  cutouts: CutoutListProps;
  weather: AtmosphereLayer;
  limits?: ShapeLimits;
  onUpdate: (patch: Partial<AtmosphereLayer>, record?: boolean) => void;
}

function PresetsCard({ onUpdate }: Pick<AtmosphereControlsProps, "onUpdate">) {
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
                  fogScale: 100,
                  turbulence: 30,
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

type Controls = Pick<AtmosphereControlsProps, "weather" | "onUpdate">;

function FogCard({ weather, onUpdate }: Controls) {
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
      <FieldRow label="Material">
        <Select
          label="Material"
          value={weather.fogMode ?? "mist"}
          options={[
            { label: "Mist", value: "mist" },
            { label: "Fog", value: "fog" },
          ]}
          onChange={(fogMode) => onUpdate({ fogMode }, true)}
        />
      </FieldRow>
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
          onChange={(fogScale) => onUpdate({ fogScale }, false)}
          onCommit={(fogScale) => onUpdate({ fogScale }, true)}
        />
        <ScrubBar
          label="Turbulence"
          value={weather.turbulence ?? FOG_DEFAULTS.turbulence}
          defaultValue={FOG_DEFAULTS.turbulence}
          min={0}
          max={100}
          unit="%"
          onChange={(turbulence) => onUpdate({ turbulence }, false)}
          onCommit={(turbulence) => onUpdate({ turbulence }, true)}
        />
      </div>
      <FieldRow label="Color">
        <Popover
          triggerIcon
          triggerClassName={colorStyles.swatch}
          triggerLabel="Fog color"
          trigger={<span className={colorStyles.tileColor} style={{ background: color }} />}
        >
          {(close) => (
            <ColorPicker
              current={color}
              shades={HAZE_COLOR_PRESETS}
              onPick={(hazeColor, record = true) => onUpdate({ hazeColor }, record)}
              onPresetPicked={close}
            />
          )}
        </Popover>
      </FieldRow>
    </AccordionCard>
  );
}

function ParticleMotion({ weather, onUpdate }: Controls) {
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
        onChange={(speed) => onUpdate({ speed }, false)}
        onCommit={(speed) => onUpdate({ speed }, true)}
      />
      <div className={styles.pairGrid}>
        <ScrubBar
          label="Sway"
          value={weather.sway ?? 50}
          min={0}
          max={100}
          unit="%"
          defaultValue={50}
          onChange={(sway) => onUpdate({ sway }, false)}
          onCommit={(sway) => onUpdate({ sway }, true)}
        />
        <ScrubBar
          label="Spin"
          value={weather.spin ?? 35}
          min={0}
          max={100}
          unit="%"
          defaultValue={35}
          onChange={(spin) => onUpdate({ spin }, false)}
          onCommit={(spin) => onUpdate({ spin }, true)}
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
        onChange={(glow) => onUpdate({ glow }, false)}
        onCommit={(glow) => onUpdate({ glow }, true)}
      />
    </>
  );
}

function ParticlesCard({ weather, onUpdate, limits }: Controls & { limits: ShapeLimits }) {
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
        <div className={styles.sliderStack}>
          <div className={styles.pairGrid}>
            <ScrubBar
              label="Count"
              value={weather.density}
              min={limits.weatherCount.min}
              max={limits.weatherCount.max}
              step={1}
              defaultValue={120}
              onChange={(density) => onUpdate({ density }, false)}
              onCommit={(density) => onUpdate({ density }, true)}
            />
            <ScrubBar
              label="Size"
              value={weather.size}
              min={limits.weatherSize.min}
              max={limits.weatherSize.max}
              unit="px"
              defaultValue={10}
              onChange={(size) => onUpdate({ size }, false)}
              onCommit={(size) => onUpdate({ size }, true)}
            />
          </div>
          <ScrubBar
            label="Size variation"
            value={weather.jitter}
            min={0}
            max={100}
            unit="%"
            defaultValue={50}
            onChange={(jitter) => onUpdate({ jitter }, false)}
            onCommit={(jitter) => onUpdate({ jitter }, true)}
          />
        </div>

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
  cutouts,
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
          onChange={(opacity) => onUpdate({ opacity }, false)}
          onCommit={(opacity) => onUpdate({ opacity }, true)}
        />
      </AccordionCard>

      <ParticlesCard weather={weather} onUpdate={onUpdate} limits={limits} />
      <FogCard weather={weather} onUpdate={onUpdate} />
      <WindCard weather={weather} onUpdate={onUpdate} />
      <GustsCard weather={weather} onUpdate={onUpdate} />
      <CutoutList {...cutouts} />
      <AccordionCard
        title="Advanced"
        preferenceKey="atmosphere-advanced"
        defaultOpen={false}
        summary={weather.seed ? `Seed ${weather.seed}` : undefined}
      >
        <SeedControl value={weather.seed ?? 0} onCommit={(seed) => onUpdate({ seed }, true)} />
      </AccordionCard>
    </>
  );
}
