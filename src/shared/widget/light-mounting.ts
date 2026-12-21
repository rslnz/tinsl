import type { EffectParams, LightMounting, StrandDirection } from "./schema.js";

export function resolveLightMounting(effect: EffectParams, legacyFringe = false): LightMounting {
  return effect.mounting ?? (legacyFringe || effect.kind === "fringe" ? "hanging" : "wire");
}

export function pointStrandAngle(effect: EffectParams): number {
  return effect.blinkAngle ?? 90;
}

export function strandDirection(effect: EffectParams): StrandDirection {
  return effect.mountDirection ?? "down";
}

export function strandThickness(effect: EffectParams): number {
  const width = effect.strandWidth;
  return typeof width === "number" && Number.isFinite(width)
    ? Math.max(0.5, Math.min(6, width))
    : 1;
}

export const MOUNT_FIELDS = [
  "mountDirection",
  "mountLength",
  "strandWidth",
  "fringeBulbs",
  "fringeMix",
  "fringeAlign",
] as const;

export const MOUNT_KEYS = ["mounting", ...MOUNT_FIELDS] as const;

export function ownsMounting(section?: EffectParams): boolean {
  return section?.mounting !== undefined;
}

export function resetLightFields(
  section: EffectParams,
  keys: readonly (keyof EffectParams)[],
): EffectParams {
  const next = { ...section };

  for (const key of keys) {
    if (key === "mounting") {
      for (const field of MOUNT_KEYS) delete next[field];
    } else delete next[key];
  }

  return next;
}

export function sectionLightMounting(base: LightMounting, section: EffectParams): LightMounting {
  return section.mounting ?? base;
}

export function lightSectionParams(base: EffectParams, section: EffectParams): EffectParams {
  if (!ownsMounting(section)) return { ...base, ...section };

  // An explicit type owns its settings even when the path later uses the same type.
  const mounting = resolveLightMounting(section);

  return {
    ...base,
    ...section,
    mounting,
    mountDirection: section.mountDirection ?? "down",
    mountLength: mountLengthPercent(section),
    strandWidth: section.strandWidth ?? 1,
    fringeBulbs: section.fringeBulbs ?? 4,
    fringeMix: section.fringeMix ?? "strand",
    fringeAlign: section.fringeAlign ?? "sag",
  };
}

export function editLightSection(current: EffectParams, patch: EffectParams): EffectParams {
  return { ...current, ...patch };
}

export function mountLengthPercent(effect: EffectParams): number {
  return Math.max(1, Math.min(100, effect.mountLength ?? 25));
}

export function lightMountLength(
  effect: EffectParams,
  mounting: LightMounting,
  size: number,
  refHeight: number,
  legacyFringe = false,
): number {
  if (mounting === "wire") return 0;
  if (effect.mountLength === undefined && effect.mounting === undefined && legacyFringe) {
    return Math.max(10, Math.min(600, effect.size ?? 90));
  }

  const height =
    effect.mountHeight && effect.mountHeight > 0 && effect.mountHeight <= 16384
      ? effect.mountHeight
      : refHeight;
  return (Math.max(10, height - size * 0.6) * mountLengthPercent(effect)) / 100;
}
