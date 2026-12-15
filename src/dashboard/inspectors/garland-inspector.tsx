import type { DecorEffect, EffectParams } from "../../shared/index.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { SeedControl } from "../ui/seed-control.js";
import { AnimationCard } from "./animation-card.js";
import { readEffectValue } from "./effect-value.js";
import { GarlandAppearance } from "./garland-appearance.js";
import { MountingCard } from "./mounting-card.js";
import type { ShapeLimits } from "./param-limits.js";
import { SagCard } from "./sag-card.js";
import { WireCard } from "./wire-card.js";

export interface GarlandControlsProps {
  closed?: boolean;
  contourSectionCount?: number;
  effect: DecorEffect;
  side: number | null;
  limits?: ShapeLimits;

  onUpdate: (patch: Partial<EffectParams>, record?: boolean) => void;
  onResetSideKey: (key: keyof EffectParams) => void;
}

export function AdvancedCard({
  effect,
  side,
  onUpdate,
  onResetSideKey,
}: Pick<GarlandControlsProps, "effect" | "side" | "onUpdate" | "onResetSideKey">) {
  const seed = readEffectValue(effect, side, "seed");

  return (
    <AccordionCard
      title="Advanced"
      defaultOpen={false}
      summary={seed.value ? `Seed ${seed.value}` : undefined}
    >
      <SeedControl
        value={seed.value ?? 0}
        overridden={seed.overridden}
        onCommit={(v) => onUpdate({ seed: v }, true)}
        onResetOverride={() => onResetSideKey("seed")}
      />
    </AccordionCard>
  );
}

export function GarlandControls({
  effect,
  closed,
  contourSectionCount,
  side,
  limits,

  onUpdate,
  onResetSideKey,
}: GarlandControlsProps) {
  const isTinsel =
    effect.type === "tinsel" || readEffectValue(effect, side, "kind").value === "tinsel";

  return (
    <>
      <GarlandAppearance
        contourSectionCount={contourSectionCount}
        spacingControl={contourSectionCount === undefined ? undefined : "edit"}
        effect={effect}
        side={side}
        limits={limits}
        onUpdate={onUpdate}
        onResetSideKey={onResetSideKey}
      />

      {!isTinsel && (
        <MountingCard
          effect={effect}
          contourSectionCount={contourSectionCount}
          closed={closed}
          side={side}
          limits={limits}
          onUpdate={onUpdate}
          onResetSideKey={onResetSideKey}
        />
      )}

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
        limits={limits}
        onUpdate={onUpdate}
        onResetSideKey={onResetSideKey}
      />

      {!isTinsel && (
        <AnimationCard
          effect={effect}
          side={side}
          onUpdate={onUpdate}
          onResetSideKey={onResetSideKey}
        />
      )}
    </>
  );
}
