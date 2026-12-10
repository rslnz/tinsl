import { type AtmosphereWidget, SNOW_COLOR_PRESETS } from "../../shared/index.js";
import { FLAKE_SHAPE_OPTIONS } from "../state/presets.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { ColorEditor } from "../ui/color-editor.js";
import {
  ICON_SIZE,
  IconCount,
  IconJitter,
  IconOpacity,
  IconSize,
  IconSparkles,
} from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { SeedControl } from "../ui/seed-control.js";
import { ShapePoolEditor } from "../ui/shape-pool-editor.js";
import { AtmosphereMotionCard } from "./atmosphere-motion-card.js";
import { AtmospherePresetsCard } from "./atmosphere-presets-card.js";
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
    <div className={styles.inspectorBody}>
      <AtmospherePresetsCard onApplyPreset={(patch) => onUpdate(patch, true)} />

      <AccordionCard title="Particles" icon={<IconSparkles size={ICON_SIZE.sm} />} defaultOpen>
        <div className={styles.sliderStack}>
          <div className={styles.pairGrid}>
            <ScrubBar
              label="Count"
              icon={<IconCount size={ICON_SIZE.sm} />}
              value={widget.density}
              min={10}
              max={2000}
              step={1}
              defaultValue={120}
              onChange={(v) => onUpdate({ density: v }, false)}
              onCommit={(v) => onUpdate({ density: v }, true)}
            />
            <ScrubBar
              label="Size"
              icon={<IconSize size={ICON_SIZE.sm} />}
              value={widget.size}
              min={2}
              max={48}
              unit="px"
              defaultValue={7}
              onChange={(v) => onUpdate({ size: v }, false)}
              onCommit={(v) => onUpdate({ size: v }, true)}
            />
          </div>
          <ScrubBar
            label="Size Variation"
            icon={<IconJitter size={ICON_SIZE.sm} />}
            value={widget.jitter}
            min={0}
            max={100}
            unit="%"
            defaultValue={50}
            onChange={(v) => onUpdate({ jitter: v }, false)}
            onCommit={(v) => onUpdate({ jitter: v }, true)}
          />
        </div>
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
        />
        <ColorEditor
          colors={widget.colors}
          colorMode={widget.colorMode ?? "random"}
          presets={SNOW_COLOR_PRESETS}
          onChangeColors={(colors) => onUpdate({ colors }, true)}
        />
      </AccordionCard>

      <AtmosphereMotionCard widget={widget} onUpdate={onUpdate} />

      <AccordionCard
        title="Glow & Opacity"
        icon={<IconOpacity size={ICON_SIZE.sm} />}
        defaultOpen={false}
      >
        <div className={styles.pairGrid}>
          <ScrubBar
            label="Glow"
            icon={<IconSparkles size={ICON_SIZE.sm} />}
            value={widget.glow ?? 20}
            min={0}
            max={100}
            step={20}
            unit="%"
            defaultValue={20}
            onChange={(v) => onUpdate({ glow: v }, false)}
            onCommit={(v) => onUpdate({ glow: v }, true)}
          />
          <ScrubBar
            label="Opacity"
            icon={<IconOpacity size={ICON_SIZE.sm} />}
            value={widget.opacity ?? 100}
            min={15}
            max={100}
            unit="%"
            defaultValue={100}
            onChange={(v) => onUpdate({ opacity: v }, false)}
            onCommit={(v) => onUpdate({ opacity: v }, true)}
          />
        </div>
        <SeedControl
          value={widget.seed ?? 0}
          onChange={(v) => onUpdate({ seed: v }, false)}
          onCommit={(v) => onUpdate({ seed: v }, true)}
        />
      </AccordionCard>
    </div>
  );
}
