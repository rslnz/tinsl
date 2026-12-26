import type { DecorEffect, EffectParams } from "../../shared/index.js";
import type { ShapeLimits } from "./param-limits.js";

export type NumericKey<T> = {
  [K in keyof T]-?: NonNullable<T[K]> extends number ? K : never;
}[keyof T];

export function bindSlider<T extends object, K extends NumericKey<T>>(
  onUpdate: (patch: Partial<T>, record?: boolean) => void,
  field: K,
) {
  return {
    onChange: (next: number) => onUpdate({ [field]: next } as Partial<T>, false),
    onCommit: (next: number) => onUpdate({ [field]: next } as Partial<T>, true),
  };
}

export function mixedFields<T>(values: readonly T[]) {
  return (field: keyof T) => {
    if (values.length < 2) return false;
    const first = JSON.stringify(values[0]?.[field]);
    return values.some((value) => JSON.stringify(value[field]) !== first);
  };
}

export interface GarlandSubCardProps {
  effect: DecorEffect & {
    mixed?: (keyof EffectParams)[];
    switches?: { sag: boolean; motion: boolean };
  };
  side: number | null;
  isTinsel?: boolean;
  limits?: ShapeLimits;
  onUpdate: (patch: Partial<EffectParams>, record?: boolean) => void;
  onResetSideKey: (key: keyof EffectParams) => void;
}

export function readEffectValue<K extends keyof EffectParams>(
  effect: DecorEffect,
  side: number | null,
  key: K,
): { value: EffectParams[K]; overridden: boolean } {
  if (side !== null) {
    const ov = effect.segmentOverrides?.[String(side)];
    if (ov && key in ov) return { value: ov[key], overridden: true };
  }

  return { value: effect[key], overridden: false };
}

export function effectSlider(
  { effect, side, onUpdate, onResetSideKey }: GarlandSubCardProps,
  field: NumericKey<EffectParams>,
  defaultValue: number,
  formatValue?: (value: number) => string,
  overrides?: { value?: number; overridden?: boolean },
) {
  const { value, overridden } = readEffectValue(effect, side, field);

  return {
    value: overrides?.value ?? value ?? defaultValue,
    formatValue: effect.mixed?.includes(field) ? () => "Mixed" : formatValue,
    defaultValue,
    overridden: overrides?.overridden ?? overridden,
    ...bindSlider(onUpdate, field),
    onResetOverride: () => onResetSideKey(field),
  };
}
