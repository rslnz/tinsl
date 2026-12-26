import type { ReactNode } from "react";
import { type DecorEffect, type EffectParams, lightSectionParams } from "../../shared/index.js";
import type { OverflowZones } from "../../shared/zones/overflow.js";
import type { SectionScope } from "../frame-selection.js";
import { mixedFields } from "./effect-value.js";
import { GarlandControls } from "./garland-inspector.js";
import type { ShapeLimits } from "./param-limits.js";
import { resetSectionOverrides, SectionOverrideContext } from "./section-override-note.js";
import { WinterControls } from "./winter-inspector.js";

interface ContourAppearanceProps {
  effect: DecorEffect;
  limits?: ShapeLimits;

  update: (patch: Partial<DecorEffect>, record?: boolean) => void;
}

function ContourSectionControls({
  effect,
  index,
  indices,
  closed,
  limits,
  update,
}: ContourAppearanceProps & { index: number; indices: number[]; closed: boolean }) {
  const overrides = effect.segmentOverrides ?? {};

  const values = indices.map((i) => lightSectionParams(effect, overrides[i] ?? {}));
  const keys = new Set(indices.flatMap((i) => Object.keys(overrides[i] ?? {}))) as Set<
    keyof EffectParams
  >;
  keys.delete("visible");
  const mixed = [...keys].filter(mixedFields(values));
  const switches = {
    sag: new Set(values.map((v) => (v.sag ?? 0) > 0)).size > 1,
    motion: new Set(values.map((v) => v.blinkMode !== "off")).size > 1,
  };
  const scoped = { ...effect, segmentOverrides: overrides, mixed, switches };
  const fields = { effect: scoped, side: index, limits, onUpdate: change, onResetSideKey: reset };

  function change(patch: EffectParams, record?: boolean) {
    const segmentOverrides = { ...overrides };
    for (const id of indices) segmentOverrides[id] = { ...overrides[id], ...patch };
    update({ segmentOverrides }, record);
  }

  function reset(key: keyof EffectParams) {
    update({ segmentOverrides: resetSectionOverrides(overrides, indices, [key]) }, true);
  }

  return (
    <SectionOverrideContext.Provider value={{ update, indices }}>
      {effect.type === "cap" || effect.type === "icicles" ? (
        <WinterControls {...fields} />
      ) : (
        <GarlandControls {...fields} closed={closed} />
      )}
    </SectionOverrideContext.Provider>
  );
}

export function ContourInspector({
  scope,
  overflow,
  closed,
  children,
  ...appearance
}: ContourAppearanceProps & {
  scope?: SectionScope;
  overflow?: OverflowZones;
  closed: boolean;
  children: ReactNode;
}) {
  const index = scope?.selected[0];
  if (scope && index !== undefined)
    return (
      <ContourSectionControls
        key={scope.selected.join("-")}
        {...appearance}
        index={index}
        indices={scope.selected}
        closed={closed}
      />
    );

  return (
    <SectionOverrideContext.Provider
      value={scope ? { select: scope.select, overflow, update: appearance.update } : null}
    >
      {children}
    </SectionOverrideContext.Provider>
  );
}
