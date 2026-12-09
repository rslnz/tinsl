import {
  COLOR_PRESETS,
  type DecorEffect,
  type EffectParams,
  type GarlandKind,
} from "@tinsl/shared";
import type { PasteScope } from "../state/editor-store.js";
import { BULB_SHAPE_OPTIONS } from "../state/presets.js";
import { ColorEditor } from "../ui/color-editor.js";
import {
  AccordionCard,
  Card,
  controlStyles,
  IconButton,
  Popover,
  Segmented,
} from "../ui/controls.js";
import {
  IconBulb,
  IconCopy,
  IconCount,
  IconDice,
  IconPalette,
  IconPaste,
  IconSize,
  IconSparkles,
  IconTinsel,
} from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { ShapePoolEditor } from "../ui/shape-pool-editor.js";
import { AnimationCard } from "./garland-animation-card.js";
import {
  CurtainCard,
  type GarlandSubCardProps,
  readEffectValue,
  WireCard,
} from "./garland-wire-cards.js";
import styles from "./inspectors.module.css";
import { SideScopeBar } from "./side-scope-bar.js";

export interface GarlandInspectorProps {
  effect: DecorEffect;
  isEdgesTrack: boolean;
  selectedSide: number | null;
  hasClipboard: boolean;
  assetPreviews: Record<string, string>;
  onSelectSide: (side: number | null) => void;
  onUpdate: (patch: Partial<EffectParams>, record?: boolean) => void;
  onResetSideKey: (key: keyof EffectParams) => void;
  onResetAllSides: () => void;
  onCopy: () => void;
  onPaste: (scope: PasteScope) => void;
  onUploadFiles: (files: FileList) => void;
  onAddUrl: (url: string) => void;
  onRemoveAsset: (id: string) => void;
}

const PASTE_OPTIONS: ReadonlyArray<readonly [PasteScope, string]> = [
  ["all", "Paste All"],
  ["style", "Paste Style & Colors"],
  ["wire", "Paste Wire & Sag"],
  ["curtain", "Paste Curtain"],
  ["blink", "Paste Animation"],
];

function CopyPasteActions({
  hasClipboard,
  onCopy,
  onPaste,
}: {
  hasClipboard: boolean;
  onCopy: () => void;
  onPaste: (scope: PasteScope) => void;
}) {
  return (
    <div className={styles.headerActions}>
      <IconButton title="Copy effect settings" onClick={onCopy}>
        <IconCopy size={14} />
      </IconButton>
      {hasClipboard ? (
        <Popover
          trigger={
            <IconButton title="Paste settings">
              <IconPaste size={14} />
            </IconButton>
          }
        >
          {(close) => (
            <>
              {PASTE_OPTIONS.map(([scope, label]) => (
                <button
                  key={scope}
                  type="button"
                  className={controlStyles.popoverItem}
                  onClick={() => {
                    onPaste(scope);
                    close();
                  }}
                >
                  {label}
                </button>
              ))}
            </>
          )}
        </Popover>
      ) : null}
    </div>
  );
}

function TinselDetailControls({ effect, side, onUpdate, onResetSideKey }: GarlandSubCardProps) {
  const fullness = readEffectValue(effect, side, "fullness");
  const sparkle = readEffectValue(effect, side, "sparkle");
  return (
    <>
      <ScrubBar
        label="Fullness"
        value={fullness.value ?? 100}
        min={50}
        max={150}
        unit="%"
        defaultValue={100}
        overridden={fullness.overridden}
        onChange={(v) => onUpdate({ fullness: v }, false)}
        onCommit={(v) => onUpdate({ fullness: v }, true)}
        onResetOverride={() => onResetSideKey("fullness")}
      />
      <ScrubBar
        label="Sparkle"
        icon={<IconSparkles size={14} />}
        value={sparkle.value ?? 35}
        min={0}
        max={100}
        unit="%"
        defaultValue={35}
        overridden={sparkle.overridden}
        onChange={(v) => onUpdate({ sparkle: v }, false)}
        onCommit={(v) => onUpdate({ sparkle: v }, true)}
        onResetOverride={() => onResetSideKey("sparkle")}
      />
    </>
  );
}

function GarlandBodyControls({
  effect,
  side,
  isTinsel,
  assetPreviews,
  onUpdate,
  onResetSideKey,
  onUploadFiles,
  onAddUrl,
  onRemoveAsset,
}: GarlandSubCardProps & {
  isTinsel: boolean;
  assetPreviews: Record<string, string>;
  onUploadFiles: (files: FileList) => void;
  onAddUrl: (url: string) => void;
  onRemoveAsset: (id: string) => void;
}) {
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
        icon={<IconSize size={14} />}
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
        <TinselDetailControls
          effect={effect}
          side={side}
          onUpdate={onUpdate}
          onResetSideKey={onResetSideKey}
        />
      ) : (
        <ScrubBar
          label="Count"
          icon={<IconCount size={14} />}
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

export function GarlandInspector({
  effect,
  isEdgesTrack,
  selectedSide,
  hasClipboard,
  assetPreviews,
  onSelectSide,
  onUpdate,
  onResetSideKey,
  onResetAllSides,
  onCopy,
  onPaste,
  onUploadFiles,
  onAddUrl,
  onRemoveAsset,
}: GarlandInspectorProps) {
  const kindVal: GarlandKind =
    effect.type === "tinsel" || readEffectValue(effect, selectedSide, "kind").value === "tinsel"
      ? "tinsel"
      : "bulbs";
  const isTinsel = kindVal === "tinsel";
  const colors = readEffectValue(effect, selectedSide, "colors");
  const colorMode = readEffectValue(effect, selectedSide, "colorMode");
  const seed = readEffectValue(effect, selectedSide, "seed");

  return (
    <div className={styles.stack}>
      <Card
        title={isTinsel ? "Tinsel" : "Lights"}
        icon={isTinsel ? <IconTinsel size={14} /> : <IconBulb size={14} />}
        actions={<CopyPasteActions hasClipboard={hasClipboard} onCopy={onCopy} onPaste={onPaste} />}
      >
        <Segmented<GarlandKind>
          value={kindVal}
          options={[
            { value: "bulbs", label: "Lights", icon: <IconBulb size={14} /> },
            { value: "tinsel", label: "Tinsel", icon: <IconTinsel size={14} /> },
          ]}
          onChange={(v) => onUpdate({ kind: v }, true)}
        />

        {isEdgesTrack ? (
          <SideScopeBar
            effect={effect}
            selectedSide={selectedSide}
            onSelectSide={onSelectSide}
            onResetAllSides={onResetAllSides}
          />
        ) : null}

        <GarlandBodyControls
          effect={effect}
          side={selectedSide}
          isTinsel={isTinsel}
          assetPreviews={assetPreviews}
          onUpdate={onUpdate}
          onResetSideKey={onResetSideKey}
          onUploadFiles={onUploadFiles}
          onAddUrl={onAddUrl}
          onRemoveAsset={onRemoveAsset}
        />
      </Card>

      <AccordionCard title="Colors" icon={<IconPalette size={14} />} defaultOpen>
        <ColorEditor
          colors={colors.value ?? ["#ffd28c"]}
          colorMode={colorMode.value ?? "seq"}
          presets={COLOR_PRESETS}
          onChangeColors={(next) => onUpdate({ colors: next }, true)}
          onChangeMode={(mode) => onUpdate({ colorMode: mode }, true)}
        />
      </AccordionCard>

      <WireCard
        effect={effect}
        side={selectedSide}
        isTinsel={isTinsel}
        onUpdate={onUpdate}
        onResetSideKey={onResetSideKey}
      />

      {!isTinsel ? (
        <>
          <CurtainCard
            effect={effect}
            side={selectedSide}
            onUpdate={onUpdate}
            onResetSideKey={onResetSideKey}
          />
          <AnimationCard
            effect={effect}
            side={selectedSide}
            onUpdate={onUpdate}
            onResetSideKey={onResetSideKey}
          />
        </>
      ) : null}

      <AccordionCard title="Seed" icon={<IconDice size={14} />} defaultOpen={false}>
        <div className={styles.row}>
          <span className={styles.rowLabel}>Randomize Pattern</span>
          <IconButton
            title="Randomize seed"
            onClick={() => onUpdate({ seed: Math.floor(Math.random() * 9999) }, true)}
          >
            <IconDice size={15} />
          </IconButton>
        </div>
        <ScrubBar
          label="Seed"
          value={seed.value ?? 0}
          min={0}
          max={9999}
          defaultValue={0}
          overridden={seed.overridden}
          onChange={(v) => onUpdate({ seed: v }, false)}
          onCommit={(v) => onUpdate({ seed: v }, true)}
          onResetOverride={() => onResetSideKey("seed")}
        />
      </AccordionCard>
    </div>
  );
}
