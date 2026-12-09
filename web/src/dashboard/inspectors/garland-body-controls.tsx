import { BULB_SHAPE_OPTIONS } from "../state/presets.js";
import { ICON_SIZE, IconCount, IconSize } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { ShapePoolEditor } from "../ui/shape-pool-editor.js";
import { type GarlandSubCardProps, readEffectValue } from "./effect-value.js";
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
  const size = readEffectValue(effect, side, "size");
  const itemCount = readEffectValue(effect, side, "itemCount");
  const jitter = readEffectValue(effect, side, "jitter");
  const colorMode = readEffectValue(effect, side, "colorMode");
  const bulbShapes = readEffectValue(effect, side, "bulbShapes");
  const assets = readEffectValue(effect, side, "assets");
  const poolOrder = readEffectValue(effect, side, "poolOrder");
  const shapeMode = readEffectValue(effect, side, "shapeMode");
  const shapesList = bulbShapes.value ?? (assets.value?.length ? [] : ["classic"]);
  const defSize = isTinsel ? 22 : 18;
  const defJitter = isTinsel ? 25 : 0;

  return (
    <>
      {!isTinsel ? (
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
      ) : null}

      <ScrubBar
        label="Size"
        icon={<IconSize size={ICON_SIZE.sm} />}
        value={size.value ?? defSize}
        min={isTinsel ? 6 : 4}
        max={isTinsel ? 80 : 96}
        unit="px"
        defaultValue={defSize}
        overridden={size.overridden}
        onChange={(v) => onUpdate({ size: v }, false)}
        onCommit={(v) => onUpdate({ size: v }, true)}
        onResetOverride={() => onResetSideKey("size")}
      />

      {isTinsel ? (
        <TinselControls
          effect={effect}
          side={side}
          onUpdate={onUpdate}
          onResetSideKey={onResetSideKey}
        />
      ) : (
        <ScrubBar
          label="Count"
          icon={<IconCount size={ICON_SIZE.sm} />}
          value={itemCount.value ?? 36}
          min={2}
          max={200}
          defaultValue={36}
          overridden={itemCount.overridden}
          onChange={(v) => onUpdate({ itemCount: v }, false)}
          onCommit={(v) => onUpdate({ itemCount: v }, true)}
          onResetOverride={() => onResetSideKey("itemCount")}
        />
      )}

      <ScrubBar
        label="Variation"
        value={jitter.value ?? defJitter}
        min={0}
        max={100}
        unit="%"
        defaultValue={defJitter}
        overridden={jitter.overridden}
        onChange={(v) => onUpdate({ jitter: v }, false)}
        onCommit={(v) => onUpdate({ jitter: v }, true)}
        onResetOverride={() => onResetSideKey("jitter")}
      />
    </>
  );
}
