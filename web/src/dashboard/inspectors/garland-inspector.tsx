import {
  COLOR_PRESETS,
  type DecorEffect,
  type DecorTrack,
  type EffectParams,
  type GarlandKind,
} from "@tinsl/shared";
import type { PasteScope } from "../state/editor-store.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { Card } from "../ui/card.js";
import { ColorEditor } from "../ui/color-editor.js";
import { ICON_SIZE, IconBulb, IconDice, IconTinsel } from "../ui/icons.js";
import { InlineRename } from "../ui/inline-rename.js";
import { SeedControl } from "../ui/seed-control.js";
import { Segmented } from "../ui/segmented.js";
import { AnimationCard } from "./animation-card.js";
import { CopyPasteActions } from "./copy-paste-actions.js";
import { CurtainCard } from "./curtain-card.js";
import { readEffectValue } from "./effect-value.js";
import { GarlandBodyControls } from "./garland-body-controls.js";
import styles from "./inspectors.module.css";
import { SagCard } from "./sag-card.js";
import { SideScopeBar } from "./side-scope-bar.js";
import { WireCard } from "./wire-card.js";

export interface GarlandInspectorProps {
  track: DecorTrack;
  effect: DecorEffect;
  selectedEffectCount: number;
  selectedSide: number | null;
  hasClipboard: boolean;
  assetPreviews: Record<string, string>;
  onSelectSide: (side: number | null) => void;
  onRenameEffect: (name: string) => void;
  onUpdate: (patch: Partial<EffectParams>, record?: boolean) => void;
  onResetSideKey: (key: keyof EffectParams) => void;
  onResetSide: () => void;
  onResetAllSides: () => void;
  onCopy: () => void;
  onPaste: (scope: PasteScope) => void;
  onUploadFiles: (files: FileList) => void;
  onAddUrl: (url: string) => void;
  onRemoveAsset: (id: string) => void;
}

const KIND_OPTIONS = [
  { value: "bulbs", label: "Lights", icon: <IconBulb size={ICON_SIZE.sm} /> },
  { value: "tinsel", label: "Tinsel", icon: <IconTinsel size={ICON_SIZE.sm} /> },
] as const;

export interface GarlandControlsProps {
  effect: DecorEffect;
  side: number | null;
  assetPreviews: Record<string, string>;
  onUpdate: (patch: Partial<EffectParams>, record?: boolean) => void;
  onResetSideKey: (key: keyof EffectParams) => void;
  onUploadFiles: (files: FileList) => void;
  onAddUrl: (url: string) => void;
  onRemoveAsset: (id: string) => void;
}

export function GarlandControls({
  effect,
  side,
  assetPreviews,
  onUpdate,
  onResetSideKey,
  onUploadFiles,
  onAddUrl,
  onRemoveAsset,
}: GarlandControlsProps) {
  const kindVal: GarlandKind =
    effect.type === "tinsel" || readEffectValue(effect, side, "kind").value === "tinsel"
      ? "tinsel"
      : "bulbs";
  const isTinsel = kindVal === "tinsel";
  const colors = readEffectValue(effect, side, "colors");
  const colorMode = readEffectValue(effect, side, "colorMode");
  const seed = readEffectValue(effect, side, "seed");

  return (
    <>
      <Card>
        <Segmented<GarlandKind>
          value={kindVal}
          options={KIND_OPTIONS}
          onChange={(v) => onUpdate({ kind: v }, true)}
        />

        <GarlandBodyControls
          effect={effect}
          side={side}
          isTinsel={isTinsel}
          assetPreviews={assetPreviews}
          onUpdate={onUpdate}
          onResetSideKey={onResetSideKey}
          onUploadFiles={onUploadFiles}
          onAddUrl={onAddUrl}
          onRemoveAsset={onRemoveAsset}
        />

        <ColorEditor
          colors={colors.value ?? ["#ffd28c"]}
          colorMode={colorMode.value ?? "seq"}
          presets={COLOR_PRESETS}
          onChangeColors={(next) => onUpdate({ colors: next }, true)}
          onChangeMode={(mode) => onUpdate({ colorMode: mode }, true)}
        />
      </Card>

      <WireCard
        effect={effect}
        side={side}
        isTinsel={isTinsel}
        onUpdate={onUpdate}
        onResetSideKey={onResetSideKey}
      />

      <SagCard
        effect={effect}
        side={side}
        isTinsel={isTinsel}
        onUpdate={onUpdate}
        onResetSideKey={onResetSideKey}
      />

      {!isTinsel ? (
        <>
          <CurtainCard
            effect={effect}
            side={side}
            onUpdate={onUpdate}
            onResetSideKey={onResetSideKey}
          />
          <AnimationCard
            effect={effect}
            side={side}
            onUpdate={onUpdate}
            onResetSideKey={onResetSideKey}
          />
        </>
      ) : null}

      <AccordionCard title="Seed" icon={<IconDice size={ICON_SIZE.sm} />} defaultOpen={false}>
        <SeedControl
          value={seed.value ?? 0}
          overridden={seed.overridden}
          onChange={(v) => onUpdate({ seed: v }, false)}
          onCommit={(v) => onUpdate({ seed: v }, true)}
          onResetOverride={() => onResetSideKey("seed")}
        />
      </AccordionCard>
    </>
  );
}

export function GarlandInspector({
  track,
  effect,
  selectedEffectCount,
  selectedSide,
  hasClipboard,
  assetPreviews,
  onSelectSide,
  onRenameEffect,
  onUpdate,
  onResetSideKey,
  onResetSide,
  onResetAllSides,
  onCopy,
  onPaste,
  onUploadFiles,
  onAddUrl,
  onRemoveAsset,
}: GarlandInspectorProps) {
  const isEdgesTrack = track.kind === "edges";
  const kindVal: GarlandKind =
    effect.type === "tinsel" || readEffectValue(effect, selectedSide, "kind").value === "tinsel"
      ? "tinsel"
      : "bulbs";
  const isTinsel = kindVal === "tinsel";
  const titleBase = isTinsel ? "Tinsel" : "Lights";
  const title = selectedEffectCount > 1 ? `${titleBase} · ${selectedEffectCount}` : titleBase;
  const colors = readEffectValue(effect, selectedSide, "colors");
  const colorMode = readEffectValue(effect, selectedSide, "colorMode");
  const seed = readEffectValue(effect, selectedSide, "seed");

  return (
    <div className={styles.inspectorLayout}>
      <div className={styles.inspectorHeader}>
        <div className={styles.inspectorTitleRow}>
          <div className={styles.inspectorTitle}>
            {isTinsel ? <IconTinsel size={ICON_SIZE.sm} /> : <IconBulb size={ICON_SIZE.sm} />}
            {selectedEffectCount > 1 ? (
              <span>{title}</span>
            ) : (
              <InlineRename
                value={effect.name ?? ""}
                placeholder={titleBase}
                onCommit={onRenameEffect}
                ariaLabel="Effect name"
              />
            )}
          </div>
          <CopyPasteActions
            effectType={effect.type}
            hasClipboard={hasClipboard}
            onCopy={onCopy}
            onPaste={onPaste}
          />
        </div>

        <Segmented<GarlandKind>
          value={kindVal}
          options={KIND_OPTIONS}
          onChange={(v) => onUpdate({ kind: v }, true)}
        />

        {isEdgesTrack ? (
          <SideScopeBar
            track={track}
            effect={effect}
            selectedSide={selectedSide}
            onSelectSide={onSelectSide}
            onToggleSideVisible={(visible) => onUpdate({ visible }, true)}
            onResetSide={onResetSide}
            onResetAllSides={onResetAllSides}
          />
        ) : null}
      </div>

      <div className={styles.inspectorBody}>
        <AccordionCard
          title={isTinsel ? "Tinsel" : "Bulbs"}
          icon={isTinsel ? <IconTinsel size={ICON_SIZE.sm} /> : <IconBulb size={ICON_SIZE.sm} />}
          defaultOpen
        >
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

        <SagCard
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

        <AccordionCard title="Seed" icon={<IconDice size={ICON_SIZE.sm} />} defaultOpen={false}>
          <SeedControl
            value={seed.value ?? 0}
            overridden={seed.overridden}
            onChange={(v) => onUpdate({ seed: v }, false)}
            onCommit={(v) => onUpdate({ seed: v }, true)}
            onResetOverride={() => onResetSideKey("seed")}
          />
        </AccordionCard>
      </div>
    </div>
  );
}
