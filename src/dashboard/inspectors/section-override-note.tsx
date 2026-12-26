import { createContext, type ReactNode, useContext } from "react";
import {
  type DecorEffect,
  type EffectParams,
  MOUNT_FIELDS,
  ownsMounting,
  resetLightFields,
  resolveLightMounting,
} from "../../shared/index.js";
import type { OverflowZones } from "../../shared/zones/overflow.js";
import { BULB_SHAPE_OPTIONS } from "../state/presets.js";
import { Button } from "../ui/button.js";
import { IconWarning } from "../ui/icons.js";
import { Popover } from "../ui/popover.js";
import { SharedButton } from "../ui/shared-button.js";
import styles from "./inspectors.module.css";

type SectionOverrides = NonNullable<DecorEffect["segmentOverrides"]>;

export const SectionOverrideContext = createContext<{
  select?: (zone: number) => void;
  indices?: number[];
  overflow?: OverflowZones;
  update: (patch: Pick<DecorEffect, "segmentOverrides">, record: boolean) => void;
} | null>(null);

export function mixedOrOverrideNote(
  effect: DecorEffect & { mixed?: (keyof EffectParams)[] },
  count: number | undefined,
  keys: readonly (keyof EffectParams)[],
  options?: { side?: number | null; group?: boolean },
): ReactNode {
  if (effect.mixed?.some((key) => keys.includes(key))) return <small>Mixed</small>;
  return sectionOverrideNote(effect, count, keys, options);
}

export function sectionOverrideNote(
  effect: DecorEffect,
  count: number | undefined,
  keys: readonly (keyof EffectParams)[],
  { side = null, group = false }: { side?: number | null; group?: boolean } = {},
): ReactNode {
  const overrides = effect.segmentOverrides;
  if (!overrides || (side === null && !count)) return null;

  const dependent = MOUNT_FIELDS.some((field) => keys.includes(field));

  function hasOverride(index: number) {
    const local = overrides?.[index];
    if (!local || (dependent && !group && ownsMounting(local))) return false;

    return keys.some((key) => local[key] !== undefined);
  }

  if (side !== null) {
    if (!hasOverride(side)) return null;

    return <UseShared section={side} overrides={overrides} keys={keys} />;
  }

  const sections = Array.from({ length: count ?? 0 }, (_, index) => index).filter(hasOverride);
  if (sections.length === 0) return null;

  return (
    <SectionOverrideList sections={sections} overrides={overrides} keys={keys} group={group} />
  );
}

export function resetSectionOverrides(
  overrides: SectionOverrides,
  sections: readonly number[],
  keys?: readonly (keyof EffectParams)[],
): SectionOverrides {
  const next = { ...overrides };

  for (const index of sections) {
    if (!keys) {
      delete next[index];
      continue;
    }

    const values = resetLightFields(next[index] ?? {}, keys);

    if (Object.keys(values).length === 0) delete next[index];
    else next[index] = values;
  }

  return next;
}

export function OverflowHint({
  direction,
  effect,
  isDisabled,
  disablePatch,
}: {
  direction: "down" | "up" | "sag";
  effect: DecorEffect;
  isDisabled: (local: EffectParams | undefined) => boolean;
  disablePatch: EffectParams;
}) {
  const context = useContext(SectionOverrideContext);
  const overflow = context?.overflow;
  if (!context || !overflow) return null;

  const overrides = effect.segmentOverrides ?? {};
  const affected = overflow[direction].filter((i) => !isDisabled(overrides[i]));
  if (!affected.length || affected.length >= overflow.count) return null;

  const text =
    affected.length === 1
      ? `Segment ${(affected[0] ?? 0) + 1} extends outside`
      : `Segments ${affected.map((i) => i + 1).join(", ")} extend outside`;

  function disable() {
    const next = { ...overrides };
    for (const i of affected) next[i] = { ...next[i], ...disablePatch };
    context?.update({ segmentOverrides: next }, true);
  }

  return (
    <div className={styles.overflowHint}>
      <IconWarning size={14} className={styles.overflowIcon} />
      <span>{text}</span>
      <Button className={styles.overflowAction} onClick={disable}>
        Exclude
      </Button>
    </div>
  );
}

const labels: Partial<Record<keyof EffectParams, string>> = {
  size: "size",
  colors: "colors",
  glow: "glow",
  bulbShapes: "shapes and images",
  fringeAlign: "alignment",
  fringeMix: "coloring",
  mounting: "mounting",
  mountDirection: "direction",
  mountLength: "length",
  strandWidth: "thickness",
  bulbOrientation: "bulb orientation",
  fringeBulbs: "bulb count",
};

function UseShared({
  section,
  overrides,
  keys,
}: {
  section: number;
  overrides: SectionOverrides;
  keys: readonly (keyof EffectParams)[];
}) {
  const context = useContext(SectionOverrideContext);
  if (!context) return null;

  return (
    <SharedButton
      label={labels[keys[0] ?? "size"] ?? "settings"}
      onClick={() =>
        context.update(
          {
            segmentOverrides: resetSectionOverrides(overrides, context.indices ?? [section], keys),
          },
          true,
        )
      }
    />
  );
}

function SectionOverrideList({
  sections,
  overrides,
  keys,
  group,
}: {
  sections: readonly number[];
  overrides: SectionOverrides;
  keys: readonly (keyof EffectParams)[];
  group: boolean;
}) {
  const context = useContext(SectionOverrideContext);
  if (!context?.select) return null;

  const { select, update } = context;

  function reset(indices: readonly number[]) {
    update({ segmentOverrides: resetSectionOverrides(overrides, indices, keys) }, true);
  }

  const label = `Customized segments for ${labels[keys[0] ?? "size"] ?? "settings"}`;
  return (
    <Popover
      className={styles.overrideAnchor}
      align="left"
      title={label}
      focusOptions
      trigger={(trigger) => (
        <Button {...trigger} quiet className={styles.overrideTrigger} aria-label={label}>
          <span className={styles.overrideDot} aria-hidden="true">
            {sections.length}
          </span>
        </Button>
      )}
    >
      {(close) => (
        <>
          <ul className={styles.overrideList} aria-label="Segments with local values">
            {sections.map((section) => {
              const values = overrides[section];
              if (!values) return null;

              return (
                <SectionOverrideRow
                  key={section}
                  section={section}
                  values={values}
                  field={group ? undefined : keys[0]}
                  onSelect={() => {
                    close();
                    select(section);
                  }}
                  onReset={group ? undefined : () => reset([section])}
                />
              );
            })}
          </ul>

          {!group && sections.length > 1 && (
            <Button
              className={styles.applyAll}
              onClick={() => {
                close();
                reset(sections);
              }}
            >
              Apply to all
            </Button>
          )}
        </>
      )}
    </Popover>
  );
}

const MOUNT_LABELS = { wire: "On wire", hanging: "Strands" };

const VALUE_LABELS: Partial<Record<keyof EffectParams, (values: EffectParams) => string>> = {
  size: ({ size }) => `${size} px`,
  glow: ({ glow }) => `${glow}%`,
  mountDirection: ({ mountDirection }) => (mountDirection === "up" ? "Up" : "Down"),
  mountLength: ({ mountLength }) => `${mountLength}%`,
  strandWidth: ({ strandWidth }) => `${strandWidth ?? 1} px`,
  mounting: (values) => MOUNT_LABELS[resolveLightMounting(values)],
  bulbOrientation: ({ bulbOrientation = "down" }) =>
    bulbOrientation.charAt(0).toUpperCase() + bulbOrientation.slice(1),
  fringeBulbs: ({ fringeBulbs }) => String(fringeBulbs),
  fringeMix: ({ fringeMix }) => (fringeMix === "strand" ? "Per strand" : "Per bulb"),
  fringeAlign: ({ fringeAlign, mountDirection }) =>
    fringeAlign === "flat" ? (mountDirection === "up" ? "Flat top" : "Flat bottom") : "Follow sag",
  colors: ({ colors }) => colors?.join(", ") || "Default color",
  bulbShapes: ({ bulbShapes, assets }) => {
    const shapes = (bulbShapes ?? []).map(
      (id) => BULB_SHAPE_OPTIONS.find((option) => option.id === id)?.label ?? id,
    );

    if (assets?.length) shapes.push(`${assets.length} images`);

    return shapes.join(", ") || "Custom order";
  },
};

function SectionOverrideRow({
  section,
  values,
  field,
  onSelect,
  onReset,
}: {
  section: number;
  values: EffectParams;
  field: keyof EffectParams | undefined;
  onSelect: () => void;
  onReset?: () => void;
}) {
  const label = `Segment ${section + 1}`;
  const value = field === undefined ? undefined : (VALUE_LABELS[field]?.(values) ?? "Local value");

  return (
    <li className={styles.overrideRow}>
      <button
        type="button"
        className={styles.overrideSectionLink}
        aria-description={value}
        onClick={onSelect}
      >
        {label}
      </button>
      {onReset && (
        <SharedButton label={`${labels[field ?? "size"]} for ${label}`} onClick={onReset} />
      )}
      {value !== undefined && (
        <span className={styles.overrideValue} title={field === "bulbShapes" ? value : undefined}>
          {field === "colors" && values.colors?.length ? (
            <span className={styles.overrideColors} aria-hidden="true">
              {[...new Set(values.colors)].map((color) => (
                <span key={color} className={styles.overrideColor} style={{ background: color }} />
              ))}
            </span>
          ) : (
            value
          )}
        </span>
      )}
    </li>
  );
}
