import { BULB_SHAPE_OPTIONS } from "../state/presets.js";
import { ICON_SIZE, IconCount, IconSize, IconSparkles } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { ShapePoolEditor } from "../ui/shape-pool-editor.js";
import { type GarlandSubCardProps, readEffectValue } from "./effect-value.js";
import styles from "./inspectors.module.css";
import { TinselControls } from "./tinsel-controls.js";

export interface GarlandBodyControlsProps extends GarlandSubCardProps {
  isTinsel: boolean;
  assetPreviews: Record<string, string>;
  onUploadFiles: (files: FileList) => void;
  onAddUrl: (url: string) => void;
  onRemoveAsset: (id: string) => void;
}

export function GarlandBodyControls({
  effect,
  side,
  isTinsel,
  assetPreviews,
  onUpdate,
  onResetSideKey,
  onUploadFiles,
  onAddUrl,
  onRemoveAsset,
}: GarlandBodyControlsProps) {
  if (isTinsel) {
    return (
      <TinselControls
        effect={effect}
        side={side}
        onUpdate={onUpdate}
        onResetSideKey={onResetSideKey}
      />
    );
  }

  const size = readEffectValue(effect, side, "size");
  const itemCount = readEffectValue(effect, side, "itemCount");
  const glow = readEffectValue(effect, side, "glow");
  const colorMode = readEffectValue(effect, side, "colorMode");
  const bulbShapes = readEffectValue(effect, side, "bulbShapes");
  const assets = readEffectValue(effect, side, "assets");
  const poolOrder = readEffectValue(effect, side, "poolOrder");
  const shapeMode = readEffectValue(effect, side, "shapeMode");
  const shapesList = bulbShapes.value ?? (assets.value?.length ? [] : ["classic"]);
  const hasFringe = (readEffectValue(effect, side, "fringePct").value ?? 0) > 0;

  return (
    <>
      <div className={styles.sliderStack}>
        <div className={styles.pairGrid}>
          <ScrubBar
            label={hasFringe ? "Strands" : "Count"}
            icon={<IconCount size={ICON_SIZE.sm} />}
            value={itemCount.value ?? 36}
            min={2}
            max={120}
            defaultValue={36}
            overridden={itemCount.overridden}
            onChange={(v) => onUpdate({ itemCount: v }, false)}
            onCommit={(v) => onUpdate({ itemCount: v }, true)}
            onResetOverride={() => onResetSideKey("itemCount")}
          />
          <ScrubBar
            label="Size"
            icon={<IconSize size={ICON_SIZE.sm} />}
            value={size.value ?? 18}
            min={6}
            max={64}
            unit="px"
            defaultValue={18}
            overridden={size.overridden}
            onChange={(v) => onUpdate({ size: v }, false)}
            onCommit={(v) => onUpdate({ size: v }, true)}
            onResetOverride={() => onResetSideKey("size")}
          />
        </div>
        <ScrubBar
          label="Glow"
          icon={<IconSparkles size={ICON_SIZE.sm} />}
          value={glow.value ?? 60}
          min={0}
          max={100}
          step={20}
          unit="%"
          defaultValue={60}
          overridden={glow.overridden}
          onChange={(v) => onUpdate({ glow: v }, false)}
          onCommit={(v) => onUpdate({ glow: v }, true)}
          onResetOverride={() => onResetSideKey("glow")}
        />
      </div>

      <ShapePoolEditor
        kind="bulb"
        options={BULB_SHAPE_OPTIONS}
        selectedShapes={shapesList}
        assets={assets.value ?? []}
        poolOrder={poolOrder.value}
        shapeMode={shapeMode.value ?? colorMode.value ?? "seq"}
        assetPreviews={assetPreviews}
        onChangeShapes={(nextShapes, nextOrder) =>
          onUpdate({ bulbShapes: nextShapes, poolOrder: nextOrder }, true)
        }
        onUploadFiles={onUploadFiles}
        onAddUrl={onAddUrl}
        onRemoveAsset={onRemoveAsset}
        onReorderPool={(nextOrder) => onUpdate({ poolOrder: nextOrder }, true)}
        onChangeMode={(mode) => onUpdate({ shapeMode: mode }, true)}
      />
    </>
  );
}
