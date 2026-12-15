import { type AtmosphereLayer, COLOR_PRESETS } from "../../shared/index.js";
import { ATMO_PRESETS, SHARED_FLAKE_OPTIONS } from "../state/presets.js";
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
import { ShapePoolEditor } from "../ui/shape-pool-editor.js";
import styles from "./inspectors.module.css";
import { DEFAULT_LIMITS, formatGlow, type ShapeLimits } from "./param-limits.js";

const HAZE_COLOR_PRESETS = [
  ["Ice mist", "#e6f0fa"],
  ["Cool smoke", "#8c939e"],
  ["Charcoal", "#4a4e57"],
  ["Warm ash", "#8c7f73"],
  ["Desert sand", "#d4b483"],
  ["Golden glow", "#f5d796"],
] as const;

export interface ParticlesControlsProps {
  weather: AtmosphereLayer;
  limits?: ShapeLimits;
  onUpdate: (patch: Partial<AtmosphereLayer>, record?: boolean) => void;
}

function PresetsCard({ onUpdate }: Pick<ParticlesControlsProps, "onUpdate">) {
  return (
    <AccordionCard title="Presets" defaultOpen={false}>
      <div className={styles.presetGrid}>
        {ATMO_PRESETS.map((preset) => (
          <Button
            key={preset.id}
            onClick={() =>
              onUpdate(
                { hazeColor: undefined, ...preset.patch, assets: [], poolOrder: undefined },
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

function MotionCard({ weather, onUpdate }: Pick<ParticlesControlsProps, "weather" | "onUpdate">) {
  const hazeVal = weather.haze ?? (weather.windLines ? 60 : 0);
  const streaksVal = weather.windStreaks ?? (weather.windLines ? 60 : 0);
  const activeHazeColor = weather.hazeColor ?? weather.colors[0] ?? "#e6f0fa";

  return (
    <AccordionCard title="Wind & Motion" defaultOpen>
      <div className={styles.sliderStack}>
        <ScrubBar
          label="Fall speed"
          value={weather.speed}
          min={-250}
          max={400}
          step={1}
          unit="px/s"
          defaultValue={45}
          onChange={(speed) => onUpdate({ speed }, false)}
          onCommit={(speed) => onUpdate({ speed }, true)}
        />
        <ScrubBar
          label="Wind"
          value={weather.wind}
          min={-450}
          max={450}
          step={1}
          unit="px/s"
          defaultValue={0}
          onChange={(wind) => onUpdate({ wind }, false)}
          onCommit={(wind) => onUpdate({ wind }, true)}
        />
        <div className={styles.pairGrid}>
          <ScrubBar
            label="Gusts"
            value={weather.gusts ?? 0}
            min={0}
            max={100}
            unit="%"
            defaultValue={0}
            onChange={(gusts) => onUpdate({ gusts }, false)}
            onCommit={(gusts) => onUpdate({ gusts }, true)}
          />
          <ScrubBar
            label="Swirl"
            value={weather.swirl ?? 0}
            min={0}
            max={100}
            unit="%"
            defaultValue={0}
            onChange={(swirl) => onUpdate({ swirl }, false)}
            onCommit={(swirl) => onUpdate({ swirl }, true)}
          />
        </div>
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
        <div className={styles.pairGrid}>
          <ScrubBar
            label="Haze"
            value={hazeVal}
            min={0}
            max={100}
            unit="%"
            defaultValue={0}
            onChange={(haze) => onUpdate({ haze, windLines: false }, false)}
            onCommit={(haze) => onUpdate({ haze, windLines: false }, true)}
          />
          <ScrubBar
            label="Wind streaks"
            value={streaksVal}
            min={0}
            max={100}
            unit="%"
            defaultValue={0}
            onChange={(windStreaks) => onUpdate({ windStreaks, windLines: false }, false)}
            onCommit={(windStreaks) => onUpdate({ windStreaks, windLines: false }, true)}
          />
        </div>
        {(hazeVal > 0 || streaksVal > 0) && (
          <FieldRow
            label="Haze color"
            labelNote={
              weather.hazeColor ? (
                <Button
                  quiet
                  className={styles.styleReset}
                  onClick={() => onUpdate({ hazeColor: undefined }, true)}
                >
                  Auto
                </Button>
              ) : (
                <small>Auto</small>
              )
            }
          >
            <Popover
              triggerIcon
              triggerClassName={colorStyles.swatch}
              triggerTitle={weather.hazeColor ?? "Auto (from palette)"}
              triggerLabel={`Haze color: ${weather.hazeColor ?? "Auto"}`}
              trigger={
                <span className={colorStyles.tileColor} style={{ background: activeHazeColor }} />
              }
            >
              {(close) => (
                <ColorPicker
                  current={activeHazeColor}
                  shades={HAZE_COLOR_PRESETS}
                  onPick={(hazeColor, record = true) => onUpdate({ hazeColor }, record)}
                  onPresetPicked={close}
                />
              )}
            </Popover>
          </FieldRow>
        )}
      </div>
    </AccordionCard>
  );
}

export function ParticlesControls({
  weather,
  limits = DEFAULT_LIMITS,
  onUpdate,
}: ParticlesControlsProps) {
  const shapes = weather.flakeShapes ?? (weather.assets?.length ? [] : ["dot"]);

  return (
    <>
      <PresetsCard onUpdate={onUpdate} />

      <AccordionCard title="Appearance" defaultOpen>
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

        <ShapePoolEditor
          kind="flake"
          options={SHARED_FLAKE_OPTIONS}
          selectedShapes={shapes}
          assets={weather.assets ?? []}
          poolOrder={weather.poolOrder}
          shapeMode={weather.shapeMode ?? "random"}
          onChangeShapes={(nextShapes, nextOrder, nextAssets) =>
            onUpdate(
              {
                flakeShapes: nextShapes,
                poolOrder: nextOrder,
                ...(nextAssets && { assets: nextAssets }),
              },
              true,
            )
          }
          onChangeMode={(shapeMode) => onUpdate({ shapeMode }, true)}
        />

        <ColorEditor
          colors={weather.colors}
          colorMode={weather.colorMode ?? "random"}
          presets={COLOR_PRESETS}
          onChangeColors={(colors, record = true) => onUpdate({ colors }, record)}
          onChangeMode={(colorMode) => onUpdate({ colorMode }, true)}
        />
      </AccordionCard>

      <MotionCard weather={weather} onUpdate={onUpdate} />

      <AccordionCard title="Glow & Opacity" defaultOpen={false}>
        <div className={styles.pairGrid}>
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
        </div>
        <SeedControl value={weather.seed ?? 0} onCommit={(seed) => onUpdate({ seed }, true)} />
      </AccordionCard>
    </>
  );
}
