import type { ReactNode } from "react";
import {
  type DecorEffect,
  type EffectParams,
  editLightSection,
  lightSectionParams,
} from "../../shared/index.js";
import type { SectionScope } from "../frame-selection.js";
import { Button } from "../ui/button.js";
import { IconReset } from "../ui/icons.js";
import { AnimationCard } from "./animation-card.js";
import { GarlandAppearance } from "./garland-appearance.js";
import styles from "./inspectors.module.css";
import { MountingCard } from "./mounting-card.js";
import type { ShapeLimits } from "./param-limits.js";
import { SagCard } from "./sag-card.js";
import {
  type OverflowZones,
  resetSectionOverrides,
  SectionOverrideContext,
} from "./section-override-note.js";
import { WireCard } from "./wire-card.js";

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
  const mixed = [...keys].filter(
    (key) => new Set(values.map((v) => JSON.stringify(v[key]))).size > 1,
  );
  const switches = {
    sag: new Set(values.map((v) => (v.sag ?? 0) > 0)).size > 1,
    motion: new Set(values.map((v) => v.blinkMode !== "off")).size > 1,
  };
  const scoped = { ...effect, segmentOverrides: overrides, mixed, switches };
  const fields = { effect: scoped, side: index, limits, onUpdate: change, onResetSideKey: reset };

  function change(patch: EffectParams, record?: boolean) {
    const segmentOverrides = { ...overrides };
    for (const id of indices) segmentOverrides[id] = editLightSection(overrides[id] ?? {}, patch);
    update({ segmentOverrides }, record);
  }

  function reset(key: keyof EffectParams) {
    update({ segmentOverrides: resetSectionOverrides(overrides, indices, [key]) }, true);
  }

  return (
    <SectionOverrideContext.Provider value={{ update, indices }}>
      <div className={styles.styleHead}>
        <span>Style</span>
        {keys.size > 0 && (
          <Button
            className={styles.styleReset}
            onClick={() =>
              update(
                { segmentOverrides: resetSectionOverrides(overrides, indices, [...keys]) },
                true,
              )
            }
          >
            <IconReset size={13} />
            Reset
          </Button>
        )}
      </div>
      <GarlandAppearance
        effect={scoped}
        side={index}
        limits={limits}
        spacingControl="inherit"
        onUpdate={change}
        onResetSideKey={reset}
      />

      <MountingCard
        effect={scoped}
        side={index}
        limits={limits}
        closed={closed}
        onUpdate={change}
        onResetSideKey={reset}
      />
      <WireCard {...fields} />
      <SagCard {...fields} />
      <AnimationCard {...fields} />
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
        key={index}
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
