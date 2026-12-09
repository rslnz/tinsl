import { type AtmosphereWidget, SNOW_COLOR_PRESETS } from "@tinsl/shared";
import { ATMO_PRESETS, FLAKE_SHAPE_OPTIONS } from "../state/presets.js";
import { ColorEditor } from "../ui/color-editor.js";
import { AccordionCard, Card, IconButton, Switch } from "../ui/controls.js";
import {
  IconCloudSnow,
  IconCount,
  IconDice,
  IconOpacity,
  IconPalette,
  IconSize,
  IconSparkles,
  IconSpeed,
  IconSwirl,
  IconWind,
} from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { FlakeShapeIcon } from "../ui/shape-icons.js";
import { ShapePoolEditor } from "../ui/shape-pool-editor.js";
import styles from "./inspectors.module.css";

export interface AtmosphereInspectorProps {
  widget: AtmosphereWidget;
  assetPreviews: Record<string, string>;
  onUpdate: (patch: Partial<AtmosphereWidget>, record?: boolean) => void;
  onUploadFiles: (files: FileList) => void;
  onAddUrl: (url: string) => void;
  onRemoveAsset: (id: string) => void;
}

export function AtmosphereInspector({
  widget,
  assetPreviews,
  onUpdate,
  onUploadFiles,
  onAddUrl,
  onRemoveAsset,
}: AtmosphereInspectorProps) {
  const shapes = widget.flakeShapes ?? (widget.assets?.length ? [] : ["dot"]);

  return (
    <div className={styles.stack}>
      <Card title="Presets" icon={<IconCloudSnow size={14} />}>
        <div className={styles.presetGrid}>
          {ATMO_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={styles.presetBtn}
              onClick={() => onUpdate({ ...preset.patch, assets: [], poolOrder: undefined }, true)}
            >
              <FlakeShapeIcon shape={preset.shapeIcon} size={14} />
              <span>{preset.label}</span>
            </button>
          ))}
        </div>
      </Card>

      <AccordionCard title="Particles" icon={<IconSparkles size={14} />} defaultOpen>
        <ShapePoolEditor
          kind="flake"
          options={FLAKE_SHAPE_OPTIONS}
          selectedShapes={shapes}
          assets={widget.assets ?? []}
          poolOrder={widget.poolOrder}
          shapeMode={widget.shapeMode ?? "random"}
          assetPreviews={assetPreviews}
          onChangeShapes={(nextShapes, nextOrder) =>
            onUpdate({ flakeShapes: nextShapes, poolOrder: nextOrder }, true)
          }
          onUploadFiles={onUploadFiles}
          onAddUrl={onAddUrl}
          onRemoveAsset={onRemoveAsset}
          onReorderPool={(nextOrder) => onUpdate({ poolOrder: nextOrder }, true)}
          onChangeMode={(shapeMode) => onUpdate({ shapeMode }, true)}
        />

        <ScrubBar
          label="Density"
          icon={<IconCount size={14} />}
          value={widget.density}
          min={0}
          max={1200}
          step={5}
          defaultValue={120}
          onChange={(v) => onUpdate({ density: v }, false)}
          onCommit={(v) => onUpdate({ density: v }, true)}
        />
        <ScrubBar
          label="Size"
          icon={<IconSize size={14} />}
          value={widget.size}
          min={1}
          max={80}
          unit="px"
          defaultValue={7}
          onChange={(v) => onUpdate({ size: v }, false)}
          onCommit={(v) => onUpdate({ size: v }, true)}
        />
        <ScrubBar
          label="Size Variation"
          value={widget.jitter}
          min={0}
          max={100}
          unit="%"
          defaultValue={50}
          onChange={(v) => onUpdate({ jitter: v }, false)}
          onCommit={(v) => onUpdate({ jitter: v }, true)}
        />
      </AccordionCard>

      <AccordionCard title="Wind & Motion" icon={<IconWind size={14} />} defaultOpen>
        <ScrubBar
          label="Speed"
          icon={<IconSpeed size={14} />}
          value={widget.speed}
          min={-400}
          max={600}
          step={5}
          defaultValue={55}
          onChange={(v) => onUpdate({ speed: v }, false)}
          onCommit={(v) => onUpdate({ speed: v }, true)}
        />
        <ScrubBar
          label="Wind"
          icon={<IconWind size={14} />}
          value={widget.wind}
          min={-600}
          max={600}
          step={5}
          defaultValue={0}
          onChange={(v) => onUpdate({ wind: v }, false)}
          onCommit={(v) => onUpdate({ wind: v }, true)}
        />
        <ScrubBar
          label="Gusts"
          value={widget.gusts ?? 0}
          min={0}
          max={100}
          unit="%"
          defaultValue={0}
          onChange={(v) => onUpdate({ gusts: v }, false)}
          onCommit={(v) => onUpdate({ gusts: v }, true)}
        />
        <ScrubBar
          label="Swirl"
          icon={<IconSwirl size={14} />}
          value={widget.swirl ?? 0}
          min={0}
          max={100}
          unit="%"
          defaultValue={0}
          onChange={(v) => onUpdate({ swirl: v }, false)}
          onCommit={(v) => onUpdate({ swirl: v }, true)}
        />
        <ScrubBar
          label="Sway"
          value={widget.sway ?? 50}
          min={0}
          max={100}
          unit="%"
          defaultValue={50}
          onChange={(v) => onUpdate({ sway: v }, false)}
          onCommit={(v) => onUpdate({ sway: v }, true)}
        />
        <ScrubBar
          label="Spin"
          value={widget.spin ?? 35}
          min={0}
          max={100}
          unit="%"
          defaultValue={35}
          onChange={(v) => onUpdate({ spin: v }, false)}
          onCommit={(v) => onUpdate({ spin: v }, true)}
        />
        <div className={styles.row}>
          <span className={styles.rowLabel}>Wind Streaks & Haze</span>
          <Switch
            label="Wind streaks"
            checked={Boolean(widget.windLines)}
            onChange={(windLines) => onUpdate({ windLines }, true)}
          />
        </div>
      </AccordionCard>

      <AccordionCard title="Colors" icon={<IconPalette size={14} />} defaultOpen>
        <ColorEditor
          colors={widget.colors}
          colorMode={widget.colorMode ?? "random"}
          presets={SNOW_COLOR_PRESETS}
          onChangeColors={(colors) => onUpdate({ colors }, true)}
          onChangeMode={(colorMode) => onUpdate({ colorMode }, true)}
        />
      </AccordionCard>

      <AccordionCard title="Glow & Opacity" icon={<IconOpacity size={14} />} defaultOpen={false}>
        <ScrubBar
          label="Glow"
          icon={<IconSparkles size={14} />}
          value={widget.glow ?? 20}
          min={0}
          max={100}
          unit="%"
          defaultValue={20}
          onChange={(v) => onUpdate({ glow: v }, false)}
          onCommit={(v) => onUpdate({ glow: v }, true)}
        />
        <ScrubBar
          label="Opacity"
          icon={<IconOpacity size={14} />}
          value={widget.opacity ?? 100}
          min={10}
          max={100}
          unit="%"
          defaultValue={100}
          onChange={(v) => onUpdate({ opacity: v }, false)}
          onCommit={(v) => onUpdate({ opacity: v }, true)}
        />
        <div className={styles.row}>
          <span className={styles.rowLabel}>Seed</span>
          <IconButton
            title="Randomize seed"
            onClick={() => onUpdate({ seed: Math.floor(Math.random() * 9999) }, true)}
          >
            <IconDice size={15} />
          </IconButton>
        </div>
        <ScrubBar
          label="Seed"
          value={widget.seed ?? 0}
          min={0}
          max={9999}
          defaultValue={0}
          onChange={(v) => onUpdate({ seed: v }, false)}
          onCommit={(v) => onUpdate({ seed: v }, true)}
        />
      </AccordionCard>
    </div>
  );
}
