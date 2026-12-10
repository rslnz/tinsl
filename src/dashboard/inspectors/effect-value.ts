import type { DecorEffect, EffectParams } from "../../shared/index.js";

export interface GarlandSubCardProps {
  effect: DecorEffect;
  side: number | null;
  isTinsel?: boolean;
  onUpdate: (patch: Partial<EffectParams>, record?: boolean) => void;
  onResetSideKey: (key: keyof EffectParams) => void;
}

export function readEffectValue<K extends keyof EffectParams>(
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
