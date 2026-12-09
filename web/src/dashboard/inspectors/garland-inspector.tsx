import {
  type BlinkDir,
  type BlinkMode,
  type BlinkTarget,
  COLOR_PRESETS,
  type DecorEffect,
  type EffectParams,
  type FringeAlign,
  type FringeMix,
  type GarlandKind,
  type WireShape,
  type WireStyle,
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
  IconCurtain,
  IconDice,
  IconPalette,
  IconPaste,
  IconSize,
  IconSparkles,
  IconSpeed,
  IconTinsel,
  IconWave,
  IconWire,
} from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { ShapePoolEditor } from "../ui/shape-pool-editor.js";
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

function readVal<K extends keyof EffectParams>(
  effect: DecorEffect,
  side: number | null,
  key: K,
): { value: EffectParams[K]; overridden: boolean } {
  if (side !== null) {
    const ov = effect.sideOverrides?.[String(side)];
    if (ov && key in ov) return { value: ov[key], overridden: true };
  }
  return { value: effect[key], overridden: false };
}

interface SubCardProps {
  effect: DecorEffect;
  side: number | null;
  isTinsel: boolean;
  onUpdate: (patch: Partial<EffectParams>, record?: boolean) => void;
  onResetSideKey: (key: keyof EffectParams) => void;
}

function WireCard({ effect, side, isTinsel, onUpdate, onResetSideKey }: SubCardProps) {
  const wireStyle = readVal(effect, side, "wireStyle");
  const wireShape = readVal(effect, side, "wireShape");
  const wireColor = readVal(effect, side, "wireColor");
  const wireOpacity = readVal(effect, side, "wireOpacity");
  const sag = readVal(effect, side, "sag");
  const spansCount = readVal(effect, side, "spansCount");
  const styleVal: WireStyle = wireStyle.value ?? "single";

  return (
    <AccordionCard title="Wire & Sag" icon={<IconWire size={14} />} defaultOpen>
      <Segmented<WireStyle>
        value={styleVal}
        options={
          isTinsel
            ? [
                { value: "single", label: "Single" },
                { value: "double", label: "Double" },
                { value: "braid", label: "Braid" },
              ]
            : [
                { value: "single", label: "Single" },
                { value: "double", label: "Double" },
                { value: "braid", label: "Braid" },
                { value: "none", label: "None" },
              ]
        }
        onChange={(v) => onUpdate({ wireStyle: v }, true)}
      />

      <Segmented<WireShape>
        value={wireShape.value ?? "straight"}
        options={[
          { value: "straight", label: "Straight" },
          { value: "wave", label: "Wave" },
          { value: "zigzag", label: "Zigzag" },
        ]}
        onChange={(v) => onUpdate({ wireShape: v }, true)}
      />

      <ScrubBar
        label="Sag"
        value={sag.value ?? (isTinsel ? 0 : 18)}
        min={0}
        max={100}
        unit="%"
        defaultValue={isTinsel ? 0 : 18}
        overridden={sag.overridden}
        onChange={(v) => onUpdate({ sag: v }, false)}
        onCommit={(v) => onUpdate({ sag: v }, true)}
        onResetOverride={() => onResetSideKey("sag")}
      />

      <ScrubBar
        label="Spans"
        value={spansCount.value ?? 2}
        min={1}
        max={24}
        defaultValue={2}
        overridden={spansCount.overridden}
        onChange={(v) => onUpdate({ spansCount: v }, false)}
        onCommit={(v) => onUpdate({ spansCount: v }, true)}
        onResetOverride={() => onResetSideKey("spansCount")}
      />

      {!isTinsel && styleVal !== "none" ? (
        <>
          <div className={styles.row}>
            <span className={styles.rowLabel}>Wire Color</span>
            <input
              type="color"
              className={styles.colorInput}
              aria-label="Wire color"
              value={wireColor.value ?? "#314339"}
              onChange={(e) => onUpdate({ wireColor: e.target.value }, true)}
            />
          </div>
          <ScrubBar
            label="Wire Opacity"
            value={wireOpacity.value ?? 100}
            min={0}
            max={100}
            unit="%"
            defaultValue={100}
            overridden={wireOpacity.overridden}
            onChange={(v) => onUpdate({ wireOpacity: v }, false)}
            onCommit={(v) => onUpdate({ wireOpacity: v }, true)}
            onResetOverride={() => onResetSideKey("wireOpacity")}
          />
        </>
      ) : null}
    </AccordionCard>
  );
}

function CurtainCard({ effect, side, onUpdate, onResetSideKey }: Omit<SubCardProps, "isTinsel">) {
  const fringePct = readVal(effect, side, "fringePct");
  const fringeBulbs = readVal(effect, side, "fringeBulbs");
  const fringeMix = readVal(effect, side, "fringeMix");
  const fringeAlign = readVal(effect, side, "fringeAlign");
  const pctVal = fringePct.value ?? 0;
  const active = pctVal > 0;

  return (
    <AccordionCard title="Curtain" icon={<IconCurtain size={14} />} defaultOpen={active}>
      <ScrubBar
        label="Drop Length"
        value={pctVal}
        min={0}
        max={100}
        unit="%"
        defaultValue={0}
        overridden={fringePct.overridden}
        onChange={(v) => onUpdate({ fringePct: v }, false)}
        onCommit={(v) => onUpdate({ fringePct: v }, true)}
        onResetOverride={() => onResetSideKey("fringePct")}
      />

      {active ? (
        <>
          <ScrubBar
            label="Bulbs / Strand"
            value={fringeBulbs.value ?? 4}
            min={1}
            max={20}
            defaultValue={4}
            overridden={fringeBulbs.overridden}
            onChange={(v) => onUpdate({ fringeBulbs: v }, false)}
            onCommit={(v) => onUpdate({ fringeBulbs: v }, true)}
            onResetOverride={() => onResetSideKey("fringeBulbs")}
          />
          <Segmented<FringeMix>
            value={fringeMix.value ?? "strand"}
            options={[
              { value: "strand", label: "Per Strand" },
              { value: "bulb", label: "Per Bulb" },
            ]}
            onChange={(v) => onUpdate({ fringeMix: v }, true)}
          />
          <Segmented<FringeAlign>
            value={fringeAlign.value ?? "sag"}
            options={[
              { value: "sag", label: "Follow Sag" },
              { value: "flat", label: "Flat Bottom" },
            ]}
            onChange={(v) => onUpdate({ fringeAlign: v }, true)}
          />
        </>
      ) : null}
    </AccordionCard>
  );
}

function BlinkDetailControls({
  effect,
  side,
  modeVal,
  hasFringe,
  onUpdate,
  onResetSideKey,
}: Omit<SubCardProps, "isTinsel"> & { modeVal: BlinkMode; hasFringe: boolean }) {
  const cycles = readVal(effect, side, "cycles");
  const depth = readVal(effect, side, "depth");
  const blinkSmooth = readVal(effect, side, "blinkSmooth");
  const blinkDuty = readVal(effect, side, "blinkDuty");
  const blinkDir = readVal(effect, side, "blinkDir");
  const blinkAngle = readVal(effect, side, "blinkAngle");
  const blinkTarget = readVal(effect, side, "blinkTarget");

  return (
    <>
      <ScrubBar
        label="Speed"
        icon={<IconSpeed size={14} />}
        value={cycles.value ?? 22}
        min={1}
        max={60}
        unit="/m"
        defaultValue={22}
        overridden={cycles.overridden}
        onChange={(v) => onUpdate({ cycles: v }, false)}
        onCommit={(v) => onUpdate({ cycles: v }, true)}
        onResetOverride={() => onResetSideKey("cycles")}
      />
      <ScrubBar
        label="Depth"
        value={depth.value ?? 56}
        min={0}
        max={100}
        unit="%"
        defaultValue={56}
        overridden={depth.overridden}
        onChange={(v) => onUpdate({ depth: v }, false)}
        onCommit={(v) => onUpdate({ depth: v }, true)}
        onResetOverride={() => onResetSideKey("depth")}
      />
      <ScrubBar
        label="Smoothness"
        value={blinkSmooth.value ?? 75}
        min={0}
        max={100}
        unit="%"
        defaultValue={75}
        overridden={blinkSmooth.overridden}
        onChange={(v) => onUpdate({ blinkSmooth: v }, false)}
        onCommit={(v) => onUpdate({ blinkSmooth: v }, true)}
        onResetOverride={() => onResetSideKey("blinkSmooth")}
      />
      <ScrubBar
        label="Duty Cycle"
        value={blinkDuty.value ?? 50}
        min={10}
        max={90}
        unit="%"
        defaultValue={50}
        overridden={blinkDuty.overridden}
        onChange={(v) => onUpdate({ blinkDuty: v }, false)}
        onCommit={(v) => onUpdate({ blinkDuty: v }, true)}
        onResetOverride={() => onResetSideKey("blinkDuty")}
      />

      {modeVal === "wave" && !hasFringe ? (
        <Segmented<BlinkDir>
          value={blinkDir.value ?? "right"}
          options={[
            { value: "right", label: "Left → Right" },
            { value: "left", label: "Right → Left" },
          ]}
          onChange={(v) => onUpdate({ blinkDir: v }, true)}
        />
      ) : null}

      {modeVal === "wave" && hasFringe ? (
        <ScrubBar
          label="Wave Angle"
          value={blinkAngle.value ?? 0}
          min={0}
          max={360}
          step={5}
          unit="°"
          defaultValue={0}
          overridden={blinkAngle.overridden}
          onChange={(v) => onUpdate({ blinkAngle: v }, false)}
          onCommit={(v) => onUpdate({ blinkAngle: v }, true)}
          onResetOverride={() => onResetSideKey("blinkAngle")}
        />
      ) : null}

      {hasFringe && (modeVal === "alternate" || modeVal === "random") ? (
        <Segmented<BlinkTarget>
          value={blinkTarget.value ?? "bulb"}
          options={[
            { value: "bulb", label: "Per Bulb" },
            { value: "strand", label: "Per Strand" },
          ]}
          onChange={(v) => onUpdate({ blinkTarget: v }, true)}
        />
      ) : null}
    </>
  );
}

function AnimationCard({ effect, side, onUpdate, onResetSideKey }: Omit<SubCardProps, "isTinsel">) {
  const glow = readVal(effect, side, "glow");
  const blinkMode = readVal(effect, side, "blinkMode");
  const fringePct = readVal(effect, side, "fringePct");
  const modeVal: BlinkMode = blinkMode.value ?? "wave";
  const hasFringe = (fringePct.value ?? 0) > 0;

  return (
    <AccordionCard title="Glow & Animation" icon={<IconWave size={14} />} defaultOpen>
      <ScrubBar
        label="Glow"
        icon={<IconSparkles size={14} />}
        value={glow.value ?? 70}
        min={0}
        max={200}
        unit="%"
        defaultValue={70}
        overridden={glow.overridden}
        onChange={(v) => onUpdate({ glow: v }, false)}
        onCommit={(v) => onUpdate({ glow: v }, true)}
        onResetOverride={() => onResetSideKey("glow")}
      />

      <Segmented<BlinkMode>
        value={modeVal}
        columns={3}
        options={[
          { value: "off", label: "Off" },
          { value: "wave", label: "Wave" },
          { value: "alternate", label: "Alt" },
          { value: "breathe", label: "Breathe" },
          { value: "random", label: "Twinkle" },
        ]}
        onChange={(v) => onUpdate({ blinkMode: v }, true)}
      />

      {modeVal !== "off" ? (
        <BlinkDetailControls
          effect={effect}
          side={side}
          modeVal={modeVal}
          hasFringe={hasFringe}
          onUpdate={onUpdate}
          onResetSideKey={onResetSideKey}
        />
      ) : null}
    </AccordionCard>
  );
}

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
              {(
                [
                  ["all", "Paste All"],
                  ["style", "Paste Style & Colors"],
                  ["wire", "Paste Wire & Sag"],
                  ["curtain", "Paste Curtain"],
                  ["blink", "Paste Animation"],
                ] as const
              ).map(([scope, label]) => (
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

function TinselDetailControls({
  effect,
  side,
  onUpdate,
  onResetSideKey,
}: Omit<SubCardProps, "isTinsel">) {
  const fullness = readVal(effect, side, "fullness");
  const sparkle = readVal(effect, side, "sparkle");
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
}: SubCardProps & {
  assetPreviews: Record<string, string>;
  onUploadFiles: (files: FileList) => void;
  onAddUrl: (url: string) => void;
  onRemoveAsset: (id: string) => void;
}) {
  const size = readVal(effect, side, "size");
  const itemCount = readVal(effect, side, "itemCount");
  const jitter = readVal(effect, side, "jitter");
  const colorMode = readVal(effect, side, "colorMode");
  const bulbShapes = readVal(effect, side, "bulbShapes");
  const assets = readVal(effect, side, "assets");
  const poolOrder = readVal(effect, side, "poolOrder");
  const shapeMode = readVal(effect, side, "shapeMode");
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
    effect.type === "tinsel" || readVal(effect, selectedSide, "kind").value === "tinsel"
      ? "tinsel"
      : "bulbs";
  const isTinsel = kindVal === "tinsel";
  const colors = readVal(effect, selectedSide, "colors");
  const colorMode = readVal(effect, selectedSide, "colorMode");
  const seed = readVal(effect, selectedSide, "seed");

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
