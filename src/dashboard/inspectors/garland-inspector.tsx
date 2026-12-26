import { type DecorEffect, type EffectParams, resolveLightMounting } from "../../shared/index.js";
import { pointStrandAngle } from "../../shared/widget/light-mounting.js";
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

  const strand = Boolean(point && !isTinsel && resolveLightMounting(effect) === "hanging");
  const props = {
    effect: strand ? { ...effect, blinkAngle: pointStrandAngle(effect) } : effect,
    side,
    isTinsel,
    limits,
    onUpdate,
    onResetSideKey,
  };

  return (
    <>
      <GarlandAppearance
        {...props}
        contourSectionCount={contourSectionCount}
        point={point}
        strand={strand}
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
          <WireCard {...props} />
          <SagCard {...props} />
        </>
      )}
      {!isTinsel && <AnimationCard {...props} />}
    </>
  );
}
