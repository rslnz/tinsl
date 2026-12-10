import {
  COLOR_PRESETS,
  type DecorEffect,
  type EffectParams,
  type GarlandKind,
} from "../../shared/index.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { Card } from "../ui/card.js";
import { ColorEditor } from "../ui/color-editor.js";
import { ICON_SIZE, IconBulb, IconDice, IconTinsel } from "../ui/icons.js";
import { SeedControl } from "../ui/seed-control.js";
import { Segmented } from "../ui/segmented.js";
import { AnimationCard } from "./animation-card.js";
import { CurtainCard } from "./curtain-card.js";
import { readEffectValue } from "./effect-value.js";
import { GarlandBodyControls } from "./garland-body-controls.js";
import { SagCard } from "./sag-card.js";
import { WireCard } from "./wire-card.js";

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
