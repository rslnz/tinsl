import { type DecorEffect, type EffectParams, resolveLightMounting } from "../../shared/index.js";
import { pointStrandAngle } from "../../shared/widget/light-mounting.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { SeedControl } from "../ui/seed-control.js";
import { AnimationCard } from "./animation-card.js";
import { readEffectValue } from "./effect-value.js";
import { GarlandAppearance } from "./garland-appearance.js";
import { MountingCard } from "./mounting-card.js";
import type { ShapeLimits } from "./param-limits.js";
import { SagCard } from "./sag-card.js";
import { WireCard } from "./wire-card.js";

interface GarlandControlsProps {
  point?: boolean;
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
  point,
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

  const strand = point && !isTinsel && resolveLightMounting(effect) === "hanging";
  const props = {
    effect: strand ? { ...effect, blinkAngle: pointStrandAngle(effect) } : effect,
    side,
    limits,
    onUpdate,
    onResetSideKey,
  };
  const pointSpacing = strand ? "strand" : "point";
  const pathSpacing =
    side !== null ? "inherit" : contourSectionCount === undefined ? undefined : "edit";

  return (
    <>
      <GarlandAppearance
        {...props}
        contourSectionCount={contourSectionCount}
        spacingControl={point ? pointSpacing : pathSpacing}
      />
      {!isTinsel && (
        <MountingCard
          {...props}
          point={point}
          contourSectionCount={contourSectionCount}
          closed={closed}
        />
      )}
      {!point && !(isTinsel && side !== null) && (
        <>
          <WireCard {...props} isTinsel={isTinsel} />
          <SagCard {...props} isTinsel={isTinsel} />
        </>
      )}
      {!isTinsel && <AnimationCard {...props} />}
    </>
  );
}
