import type { EffectParams, LightMounting, StrandDirection } from "./widget-schema.js";

export function resolveLightMounting(effect: EffectParams, legacyFringe = false): LightMounting {
  return (
    effect.mounting ??
    (legacyFringe || (effect.fringePct ?? effect.fringeLen ?? 0) > 0 ? "hanging" : "wire")
  );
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
  "fringeLen",
] as const;

export const MOUNT_KEYS = ["mounting", "fringePct", ...MOUNT_FIELDS] as const;

export function ownsMounting(section?: EffectParams): boolean {
  return section?.mounting !== undefined || section?.fringePct !== undefined;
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
  if (section.mounting !== undefined) return section.mounting;
  // Legacy section values used zero as an explicit off switch.
  return section.fringePct === undefined ? base : resolveLightMounting(section);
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
    fringePct: section.fringePct,
    fringeLen: section.fringeLen,
    fringeBulbs: section.fringeBulbs ?? 4,
    fringeMix: section.fringeMix ?? "strand",
    fringeAlign: section.fringeAlign ?? "sag",
  };
}

export function editLightSection(current: EffectParams, patch: EffectParams): EffectParams {
  const next = { ...current, ...patch };

  if (patch.mounting !== undefined && current.fringePct !== undefined) {
    if (current.fringePct > 0 && next.mountLength === undefined)
      next.mountLength = current.fringePct;

    delete next.fringePct;
  }

  return next;
}

export function mountLengthPercent(effect: EffectParams): number {
  const legacy = effect.fringePct || 25;
  return Math.max(1, Math.min(100, effect.mountLength ?? legacy));
}

export function lightMountLength(
  effect: EffectParams,
  mounting: LightMounting,
  size: number,
  refHeight: number,
  legacyFringe = false,
): number {
  if (mounting === "wire") return 0;

  if (effect.mountLength === undefined && effect.mounting === undefined) {
    if (effect.fringePct !== undefined)
      return (
        (Math.max(10, refHeight - size * 0.6) * Math.max(0, Math.min(100, effect.fringePct))) / 100
      );

    if (effect.fringeLen !== undefined) return Math.max(0, Math.min(600, effect.fringeLen));
    if (legacyFringe) return Math.max(10, Math.min(600, effect.size ?? 90));
  }

  return (Math.max(10, refHeight - size * 0.6) * mountLengthPercent(effect)) / 100;
}
